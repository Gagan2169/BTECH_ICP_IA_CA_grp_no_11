const fs = require('node:fs');
const path = require('node:path');
const { Client, LocalAuth } = require('whatsapp-web.js');
const QRCode = require('qrcode');
const { config } = require('../config/env');
const AppError = require('../utils/AppError');
const { createMessageFilter, normalizeNumber } = require('./filters');
const { createMessageHandler } = require('./messageHandler');
const replies = require('./replies');

/**
 * Owns the single whatsapp-web.js client for the process.
 *
 * Only this file talks to WhatsApp. It exposes:
 *   initializeWhatsApp(), getWhatsAppStatus(), getWhatsAppQr(),
 *   sendWhatsAppMessage(number, message), logoutWhatsApp(), shutdownWhatsApp(),
 *   configureProcessors({ processTextCommand, processVoiceNote })
 *
 * The server registers the AI/ledger processors through configureProcessors();
 * this client itself never parses language or writes to MongoDB.
 */

const STATUS = Object.freeze({
  NOT_INITIALIZED: 'not_initialized',
  INITIALIZING: 'initializing',
  QR_READY: 'qr_ready',
  AUTHENTICATED: 'authenticated',
  READY: 'ready',
  DISCONNECTED: 'disconnected',
  AUTH_FAILURE: 'auth_failure',
  ERROR: 'error',
  LOGGED_OUT: 'logged_out',
});

// Back-off between reconnection attempts, capped at two minutes.
const RECONNECT_DELAYS_MS = [5000, 15000, 30000, 60000, 120000];

let client = null;
let status = STATUS.NOT_INITIALIZED;
let currentQrDataUrl = null;
let qrGeneratedAt = null;
let connectedAt = null;
let lastError = null;
let whatsappState = null;
/** { code, phone, requestedAt } while a phone-number pairing is pending. */
let pairing = null;
let reconnectAttempt = 0;
let reconnectTimer = null;
let isStarting = false;
let isShuttingDown = false;

// Registered by server.js before the client starts receiving messages.
const processors = {
  processTextCommand: null,
  processVoiceNote: null,
};

const messageFilter = createMessageFilter({ ownerNumber: config.whatsappOwnerNumber });

const messageHandler = createMessageHandler({
  sendMessage: (to, text) => sendWhatsAppMessage(to, text),
  mediaDirectory: config.whatsappMediaPath,
  // Voice notes are kept so the owner can play them back from Voice Logs.
  // They are served only through the authenticated audio endpoint.
  keepAudioFiles: true,
  processTextCommand: async (payload) =>
    processors.processTextCommand
      ? processors.processTextCommand(payload)
      : { handled: false, reply: replies.aiNotConnected() },
  processVoiceNote: async (payload) =>
    processors.processVoiceNote
      ? processors.processVoiceNote(payload)
      : { handled: false, reply: replies.voiceAiNotConnected() },
});

const isReady = () => status === STATUS.READY && Boolean(client);

const getWhatsAppStatus = () => ({
  status,
  connected: status === STATUS.READY,
  clientInitialized: Boolean(client),
  // The WhatsApp account this server is linked to, when it is known.
  linkedNumber: client?.info?.wid?.user ?? null,
  linkedName: client?.info?.pushname ?? null,
  platform: client?.info?.platform ?? null,
  ownerConfigured: Boolean(config.whatsappOwnerNumber),
  qrAvailable: Boolean(currentQrDataUrl),
  qrGeneratedAt,
  connectedAt,
  whatsappState,
  lastError,
  pairing,
  reconnectAttempt,
});

const getWhatsAppQr = () =>
  currentQrDataUrl
    ? { dataUrl: currentQrDataUrl, generatedAt: qrGeneratedAt, status }
    : null;

const ensureSessionDirectory = () => {
  fs.mkdirSync(config.whatsappSessionPath, { recursive: true });
};

const clearReconnectTimer = () => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
};

const destroyClient = async () => {
  if (!client) return;
  const active = client;
  client = null;
  try {
    await active.destroy();
  } catch {
    // Already gone; nothing to clean up.
  }
};

/**
 * Sends a text message. Throws a 503 AppError when the client is not ready so
 * callers (routes, AI module) get an honest failure instead of a silent drop.
 */
const sendWhatsAppMessage = async (number, message) => {
  if (!isReady()) {
    throw new AppError('WHATSAPP_NOT_READY', `WhatsApp is not connected (status: ${status})`, 503);
  }

  const chatId = String(number).includes('@') ? String(number) : `${normalizeNumber(number)}@c.us`;
  return client.sendMessage(chatId, String(message));
};

const scheduleReconnect = () => {
  if (isShuttingDown || status === STATUS.AUTH_FAILURE) return;

  const delay = RECONNECT_DELAYS_MS[Math.min(reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
  reconnectAttempt += 1;
  clearReconnectTimer();

  console.log(`  ↻ WhatsApp reconnecting in ${Math.round(delay / 1000)}s (attempt ${reconnectAttempt})`);

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (isShuttingDown) return;
    await destroyClient();
    await initializeWhatsApp();
  }, delay);

  if (typeof reconnectTimer.unref === 'function') reconnectTimer.unref();
};

const handleIncomingMessage = async (message) => {
  const decision = messageFilter.evaluate(message);

  if (!decision.accepted) {
    console.log(`  ⤫ WhatsApp message ignored: ${decision.reason}`);
    return;
  }

  const result = await messageHandler.handle({
    message,
    kind: decision.kind,
    messageId: decision.messageId,
  });

  console.log(`  ✔ WhatsApp ${decision.kind} from ${normalizeNumber(message.from)} → ${result.outcome}`);
};

const attachClientEvents = (waClient) => {
  waClient.on('qr', async (qr) => {
    try {
      // Rendered to a data URL so the dashboard can display it without a file.
      currentQrDataUrl = await QRCode.toDataURL(qr, { margin: 1, width: 320 });
      qrGeneratedAt = new Date().toISOString();
      status = STATUS.QR_READY;
      console.log('  ◇ WhatsApp QR ready. Open GET /api/v1/whatsapp/qr (authenticated) to scan it.');
    } catch (error) {
      status = STATUS.ERROR;
      lastError = `QR generation failed: ${error.message}`;
      console.error(`  ✖ ${lastError}`);
    }
  });

  waClient.on('authenticated', () => {
    status = STATUS.AUTHENTICATED;
    currentQrDataUrl = null;
    qrGeneratedAt = null;
    pairing = null;
    lastError = null;
    console.log('  ✔ WhatsApp authenticated');
  });

  waClient.on('ready', () => {
    status = STATUS.READY;
    connectedAt = new Date().toISOString();
    pairing = null;
    lastError = null;
    reconnectAttempt = 0;
    console.log(
      `  ✔ WhatsApp ready${config.whatsappOwnerNumber ? '' : ' (⚠ WHATSAPP_OWNER_NUMBER is empty — all senders are ignored)'}`,
    );
  });

  waClient.on('auth_failure', (message) => {
    status = STATUS.AUTH_FAILURE;
    lastError = `Authentication failed: ${message || 'unknown reason'}`;
    console.error(`  ✖ ${lastError}. Delete the session (POST /api/v1/whatsapp/logout) and restart.`);
  });

  waClient.on('disconnected', (reason) => {
    status = STATUS.DISCONNECTED;
    lastError = `Disconnected: ${reason || 'unknown reason'}`;
    connectedAt = null;
    console.warn(`  ⚠ ${lastError}`);
    scheduleReconnect();
  });

  waClient.on('change_state', (state) => {
    whatsappState = state;
  });

  waClient.on('error', (error) => {
    status = STATUS.ERROR;
    lastError = error?.message || String(error);
    console.error(`  ✖ WhatsApp client error: ${lastError}`);
  });

  // Fired for both incoming and outgoing messages; the filter drops our own.
  waClient.on('message', (message) => {
    handleIncomingMessage(message).catch((error) => {
      console.error(`  ✖ WhatsApp message handling crashed: ${error.message}`);
    });
  });
};

/**
 * Boots Puppeteer + WhatsApp, reusing the saved LocalAuth session if present.
 * Resolves with the current status; it never throws, so the API keeps running
 * even when WhatsApp cannot start.
 */
const initializeWhatsApp = async () => {
  if (isStarting || client) return getWhatsAppStatus();

  isStarting = true;
  status = STATUS.INITIALIZING;
  lastError = null;

  if (!config.whatsappOwnerNumber) {
    console.warn(
      '  ⚠ WHATSAPP_OWNER_NUMBER is empty. The bot will connect but ignore every incoming message.',
    );
  }

  try {
    ensureSessionDirectory();

    client = new Client({
      authStrategy: new LocalAuth({ dataPath: config.whatsappSessionPath }),
      puppeteer: {
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
      },
    });

    attachClientEvents(client);
    await client.initialize();
  } catch (error) {
    status = STATUS.ERROR;
    lastError = error?.message || String(error);
    console.error(`  ✖ WhatsApp failed to start: ${lastError}`);
    await destroyClient();
  } finally {
    isStarting = false;
  }

  return getWhatsAppStatus();
};

/**
 * Alternative to scanning the QR: ask WhatsApp for an 8-character pairing code
 * that the owner types into WhatsApp → Linked devices → Link with phone number.
 * Must be called while the client is still showing a QR.
 */
const requestPairingCode = async (phoneNumber) => {
  const digits = String(phoneNumber ?? '').replace(/\D/g, '');

  if (digits.length < 10 || digits.length > 15) {
    throw new AppError(
      'INVALID_PHONE_NUMBER',
      'Send the number in international format, digits only (for example 919876543210).',
      400,
    );
  }

  if (!client) {
    throw new AppError(
      'WHATSAPP_NOT_STARTED',
      'WhatsApp is not running on the server yet. Start it first.',
      409,
    );
  }

  if (status === STATUS.READY) {
    throw new AppError('WHATSAPP_ALREADY_CONNECTED', 'WhatsApp is already connected.', 409);
  }

  if (typeof client.requestPairingCode !== 'function') {
    throw new AppError(
      'PAIRING_UNSUPPORTED',
      'This whatsapp-web.js build cannot request a pairing code.',
      501,
    );
  }

  try {
    const code = await client.requestPairingCode(digits);
    pairing = { code, phone: digits, requestedAt: new Date().toISOString() };
    console.log(`  ◇ WhatsApp pairing code requested for ${digits}`);
    return pairing;
  } catch (error) {
    throw new AppError('PAIRING_FAILED', `WhatsApp refused the pairing request: ${error.message}`, 502);
  }
};

/**
 * Abandons a pairing-code attempt and returns the client to QR mode.
 * Pairing puts WhatsApp into alternative-device-linking mode, which stops the
 * QR from rotating, so switching methods has to be explicit.
 */
const cancelPairing = async () => {
  if (!client || typeof client.cancelPairingCode !== 'function') {
    pairing = null;
    return getWhatsAppStatus();
  }

  try {
    await client.cancelPairingCode();
  } catch (error) {
    console.warn(`  ⚠ Could not cancel the pairing session: ${error.message}`);
  }

  pairing = null;

  if (status !== STATUS.READY) status = STATUS.QR_READY;

  return getWhatsAppStatus();
};

/**
 * Wipes the WhatsApp session. The cookie store is deleted from disk because a
 * "logout" that leaves a valid session behind is not a logout.
 */
const logoutWhatsApp = async () => {
  isShuttingDown = true;
  clearReconnectTimer();

  try {
    if (client) {
      try {
        await client.logout();
      } catch {
        // Already logged out or never connected.
      }
      await client.destroy().catch(() => {});
    }
  } finally {
    client = null;
    status = STATUS.LOGGED_OUT;
    currentQrDataUrl = null;
    qrGeneratedAt = null;
    connectedAt = null;
    whatsappState = null;
    pairing = null;
    reconnectAttempt = 0;
    lastError = null;

    try {
      fs.rmSync(config.whatsappSessionPath, { recursive: true, force: true });
    } catch (error) {
      console.warn(`  ⚠ Could not delete the WhatsApp session directory: ${error.message}`);
    }

    isShuttingDown = false;
  }

  console.log('  ✔ WhatsApp session cleared');
  return getWhatsAppStatus();
};

/** Graceful shutdown used by server.js on SIGINT/SIGTERM. */
const shutdownWhatsApp = async () => {
  isShuttingDown = true;
  clearReconnectTimer();
  await destroyClient();
  console.log('  ✔ WhatsApp client closed');
};

/**
 * Member 2 hook. Passing either function replaces the "not connected yet"
 * default; both receive the payload described in messageHandler.js.
 */
const configureProcessors = (next = {}) => {
  if (typeof next.processTextCommand === 'function') {
    processors.processTextCommand = next.processTextCommand;
  }
  if (typeof next.processVoiceNote === 'function') {
    processors.processVoiceNote = next.processVoiceNote;
  }
  return { ...processors };
};

module.exports = {
  STATUS,
  initializeWhatsApp,
  getWhatsAppStatus,
  getWhatsAppQr,
  requestPairingCode,
  cancelPairing,
  sendWhatsAppMessage,
  logoutWhatsApp,
  shutdownWhatsApp,
  configureProcessors,
  isReady,
  whatsappMediaPath: config.whatsappMediaPath,
};
