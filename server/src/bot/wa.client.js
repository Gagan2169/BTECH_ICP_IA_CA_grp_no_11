'use strict';

/**
 * wa.client.js
 * Owns the whatsapp-web.js client: LocalAuth session, QR code, connection
 * status, auto-reconnect and sending messages.
 *
 * Public API:
 *   initializeWhatsApp()            start (or resume) the connection
 *   getWhatsAppStatus()             current status object
 *   getQrCode()                     latest QR (raw string + PNG data URL)
 *   sendWhatsAppMessage(num, text)  send a text message
 *   logoutWhatsApp()                log out and delete the saved session
 *   shutdownWhatsApp()              stop gracefully, KEEP the saved session
 *   whatsappEvents                  EventEmitter: 'status', 'qr', 'ready'
 */

const fs = require('fs/promises');
const path = require('path');
const EventEmitter = require('events');
const QRCode = require('qrcode');
const qrcodeTerminal = require('qrcode-terminal');
const { Client, LocalAuth } = require('whatsapp-web.js');

const { normalizeNumber } = require('./filters');
const { handleIncomingMessage } = require('./messageHandler');

const log = {
  info: (...a) => console.log('[WA:client]', ...a),
  warn: (...a) => console.warn('[WA:client]', ...a),
  error: (...a) => console.error('[WA:client]', ...a),
};

/* -------------------------------------------------------------------------- */
/* Constants, config, errors                                                  */
/* -------------------------------------------------------------------------- */

const STATUS = Object.freeze({
  IDLE: 'idle',
  INITIALIZING: 'initializing',
  QR_READY: 'qr_ready',
  AUTHENTICATED: 'authenticated',
  READY: 'ready',
  DISCONNECTED: 'disconnected',
  RECONNECTING: 'reconnecting',
  AUTH_FAILURE: 'auth_failure',
  ERROR: 'error',
  LOGGED_OUT: 'logged_out',
});

class WhatsAppError extends Error {
  constructor(message, code = 'WA_ERROR', statusCode = 500) {
    super(message);
    this.name = 'WhatsAppError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

const toInt = (value, fallback) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

// Read at call time so dotenv has already been loaded by the main server.
function getConfig() {
  return {
    sessionPath: path.resolve(process.env.WA_SESSION_PATH || './.wwebjs_auth'),
    clientId: process.env.WA_CLIENT_ID || 'munim-ai',
    headless: process.env.WA_HEADLESS !== 'false',
    noSandbox: process.env.WA_NO_SANDBOX !== 'false',
    executablePath: process.env.WA_PUPPETEER_EXECUTABLE_PATH || undefined,
    printQr: process.env.WA_PRINT_QR !== 'false',
    maxReconnectAttempts: toInt(process.env.WA_MAX_RECONNECT_ATTEMPTS, 5),
    reconnectDelayMs: toInt(process.env.WA_RECONNECT_DELAY_MS, 5000),
    healthCheckMs: toInt(process.env.WA_HEALTH_CHECK_MS, 60000),
  };
}

/* -------------------------------------------------------------------------- */
/* Module state                                                               */
/* -------------------------------------------------------------------------- */

let client = null;
let starting = false;
let manualStop = false;
let reconnectTimer = null;
let reconnectAttempts = 0;
let watchdog = null;
let watchdogFailures = 0;

const whatsappEvents = new EventEmitter();

const state = {
  status: STATUS.IDLE,
  qr: null,
  qrDataUrl: null,
  qrUpdatedAt: null,
  me: null,
  readyAt: null,
  lastError: null,
  lastDisconnectReason: null,
  updatedAt: new Date().toISOString(),
};

function setStatus(status, patch = {}) {
  const previous = state.status;
  Object.assign(state, patch, { status, updatedAt: new Date().toISOString() });
  if (previous !== status) {
    log.info(`status: ${previous} -> ${status}`);
    whatsappEvents.emit('status', getWhatsAppStatus());
  }
}

/* -------------------------------------------------------------------------- */
/* Public getters                                                             */
/* -------------------------------------------------------------------------- */

function getWhatsAppStatus() {
  return {
    status: state.status,
    isReady: state.status === STATUS.READY,
    hasQr: Boolean(state.qr),
    me: state.me,
    readyAt: state.readyAt,
    lastError: state.lastError,
    lastDisconnectReason: state.lastDisconnectReason,
    reconnectAttempts,
    updatedAt: state.updatedAt,
  };
}

function getQrCode() {
  return { qr: state.qr, qrDataUrl: state.qrDataUrl, updatedAt: state.qrUpdatedAt };
}

const isWhatsAppReady = () => state.status === STATUS.READY;

/* -------------------------------------------------------------------------- */
/* Client lifecycle                                                           */
/* -------------------------------------------------------------------------- */

function buildClient() {
  const cfg = getConfig();

  const args = ['--disable-dev-shm-usage', '--disable-gpu', '--no-first-run'];
  if (cfg.noSandbox) args.push('--no-sandbox', '--disable-setuid-sandbox');

  return new Client({
    authStrategy: new LocalAuth({
      clientId: cfg.clientId,
      dataPath: cfg.sessionPath,
    }),
    puppeteer: {
      headless: cfg.headless,
      executablePath: cfg.executablePath,
      args,
    },
  });
}

function attachEvents(c) {
  const isCurrent = () => c === client; // ignore events from a replaced client

  c.on('loading_screen', (percent, message) => {
    if (isCurrent()) log.info(`loading ${percent}% - ${message}`);
  });

  c.on('qr', async (qr) => {
    if (!isCurrent()) return;
    let qrDataUrl = null;
    try {
      qrDataUrl = await QRCode.toDataURL(qr, { margin: 2, width: 320 });
    } catch (err) {
      log.warn('Could not render QR image:', err.message);
    }
    setStatus(STATUS.QR_READY, {
      qr,
      qrDataUrl,
      qrUpdatedAt: new Date().toISOString(),
      lastError: null,
    });
    whatsappEvents.emit('qr', getQrCode());

    log.info('Scan the QR code with WhatsApp > Linked devices.');
    if (getConfig().printQr) qrcodeTerminal.generate(qr, { small: true });
  });

  c.on('authenticated', () => {
    if (!isCurrent()) return;
    log.info('Authenticated (session saved by LocalAuth).');
    setStatus(STATUS.AUTHENTICATED, { qr: null, qrDataUrl: null, lastError: null });
  });

  c.on('auth_failure', async (message) => {
    if (!isCurrent()) return;
    log.error('Authentication failure:', message);
    setStatus(STATUS.AUTH_FAILURE, { lastError: String(message), qr: null, qrDataUrl: null });
    // A broken session is useless: wipe it so the next attempt shows a fresh QR.
    await destroyClient();
    await clearSessionData();
    scheduleReconnect('auth_failure');
  });

  c.on('ready', () => {
    if (!isCurrent()) return;
    reconnectAttempts = 0;
    const me = (c.info && c.info.wid && c.info.wid.user) || null;
    log.info(`WhatsApp is ready${me ? ` (linked number: ${me})` : ''}.`);
    setStatus(STATUS.READY, {
      qr: null,
      qrDataUrl: null,
      me,
      readyAt: new Date().toISOString(),
      lastError: null,
    });
    whatsappEvents.emit('ready', getWhatsAppStatus());
    startWatchdog();
  });

  c.on('change_state', (newState) => {
    if (isCurrent()) log.info(`WhatsApp state changed: ${newState}`);
  });

  c.on('disconnected', async (reason) => {
    if (!isCurrent()) return;
    log.warn(`Disconnected: ${reason}`);
    setStatus(STATUS.DISCONNECTED, {
      lastDisconnectReason: String(reason),
      readyAt: null,
      me: null,
    });
    await destroyClient();
    if (String(reason).toUpperCase() === 'LOGOUT') {
      // Logged out from the phone: session is invalid, a new QR is needed.
      await clearSessionData();
      reconnectAttempts = 0;
    }
    scheduleReconnect(`disconnected (${reason})`);
  });

  c.on('message', (msg) => {
    if (!isCurrent()) return;
    handleIncomingMessage(msg).catch((err) => log.error('Message handler crashed:', err));
  });
}

async function destroyClient() {
  stopWatchdog();
  const c = client;
  client = null;
  if (!c) return;
  try {
    c.removeAllListeners();
    await c.destroy();
  } catch (err) {
    log.warn('Error while destroying client:', err.message);
  }
}

async function clearSessionData() {
  const { sessionPath, clientId } = getConfig();
  const dir = path.join(sessionPath, `session-${clientId}`);
  try {
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    log.info('Saved session removed.');
  } catch (err) {
    log.warn(`Could not remove session folder (${dir}):`, err.message);
  }
}

/* -------------------------------------------------------------------------- */
/* Reconnect + health check                                                   */
/* -------------------------------------------------------------------------- */

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect(reason) {
  if (manualStop || reconnectTimer) return;
  const cfg = getConfig();

  if (reconnectAttempts >= cfg.maxReconnectAttempts) {
    log.error(`Giving up after ${reconnectAttempts} reconnect attempts (${reason}).`);
    setStatus(STATUS.ERROR, {
      lastError: `Gave up after ${reconnectAttempts} reconnect attempts. Call POST /connect to retry.`,
    });
    return;
  }

  reconnectAttempts += 1;
  const delay = Math.min(cfg.reconnectDelayMs * 2 ** (reconnectAttempts - 1), 60000);
  log.warn(
    `Reconnecting in ${Math.round(delay / 1000)}s ` +
      `(attempt ${reconnectAttempts}/${cfg.maxReconnectAttempts}) - ${reason}`
  );
  setStatus(STATUS.RECONNECTING);

  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    startClient().catch((err) => log.error('Reconnect failed:', err));
  }, delay);
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Detects a frozen / crashed browser that never fires 'disconnected'.
function startWatchdog() {
  stopWatchdog();
  const { healthCheckMs } = getConfig();
  if (!healthCheckMs) return;

  watchdog = setInterval(async () => {
    const c = client;
    if (!c || state.status !== STATUS.READY) return;
    try {
      const waState = await withTimeout(c.getState(), 15000, 'getState');
      if (!waState) throw new Error('getState returned nothing');
      watchdogFailures = 0;
    } catch (err) {
      watchdogFailures += 1;
      log.warn(`Health check failed (${watchdogFailures}/2): ${err.message}`);
      if (watchdogFailures >= 2 && c === client) {
        watchdogFailures = 0;
        setStatus(STATUS.DISCONNECTED, { lastDisconnectReason: 'health_check_failed' });
        await destroyClient();
        scheduleReconnect('health check failed');
      }
    }
  }, healthCheckMs);
  watchdog.unref();
}

function stopWatchdog() {
  if (watchdog) clearInterval(watchdog);
  watchdog = null;
  watchdogFailures = 0;
}

/* -------------------------------------------------------------------------- */
/* Start / stop                                                               */
/* -------------------------------------------------------------------------- */

async function startClient() {
  if (starting) return getWhatsAppStatus();
  starting = true;
  try {
    manualStop = false;
    clearReconnectTimer();
    await destroyClient();

    setStatus(STATUS.INITIALIZING, { lastError: null });
    const c = buildClient();
    client = c;
    attachEvents(c);

    // Do not await: initialize() can take a while (QR scan etc.) and must not
    // block the Express server from starting.
    c.initialize().catch(async (err) => {
      if (c !== client) return;
      log.error('initialize() failed:', err.message);
      setStatus(STATUS.ERROR, { lastError: err.message });
      await destroyClient();
      scheduleReconnect('initialize failed');
    });
  } catch (err) {
    log.error('Could not start WhatsApp client:', err);
    setStatus(STATUS.ERROR, { lastError: err.message });
    await destroyClient();
    scheduleReconnect('start failed');
  } finally {
    starting = false;
  }
  return getWhatsAppStatus();
}

/**
 * Starts the WhatsApp connection. Safe to call more than once.
 * Returns immediately with the current status (it does not wait for the QR scan).
 */
async function initializeWhatsApp() {
  const active = [STATUS.INITIALIZING, STATUS.QR_READY, STATUS.AUTHENTICATED, STATUS.READY];
  if (client && active.includes(state.status)) return getWhatsAppStatus();

  reconnectAttempts = 0;
  return startClient();
}

/**
 * Stops the client but KEEPS the saved session (use on server shutdown).
 */
async function shutdownWhatsApp() {
  manualStop = true;
  clearReconnectTimer();
  await destroyClient();
  setStatus(STATUS.IDLE, { qr: null, qrDataUrl: null, me: null, readyAt: null });
  return getWhatsAppStatus();
}

/**
 * Logs the bot out of WhatsApp and deletes the saved session.
 * The next initializeWhatsApp() will show a new QR code.
 */
async function logoutWhatsApp() {
  manualStop = true;
  clearReconnectTimer();

  const c = client;
  if (c) {
    try {
      await c.logout();
    } catch (err) {
      log.warn('logout() failed (continuing cleanup):', err.message);
    }
  }
  await destroyClient();
  await clearSessionData();

  reconnectAttempts = 0;
  setStatus(STATUS.LOGGED_OUT, {
    qr: null,
    qrDataUrl: null,
    me: null,
    readyAt: null,
    lastError: null,
  });
  return getWhatsAppStatus();
}

/* -------------------------------------------------------------------------- */
/* Sending                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Sends a text message to a phone number.
 * @param {string} number  e.g. "919876543210", "+91 98765 43210" or "9876543210"
 * @param {string} message text to send
 * @param {object} [options] extra whatsapp-web.js sendMessage options
 */
async function sendWhatsAppMessage(number, message, options = {}) {
  if (!client || state.status !== STATUS.READY) {
    throw new WhatsAppError('WhatsApp client is not ready', 'NOT_READY', 503);
  }
  if (typeof message !== 'string' || !message.trim()) {
    throw new WhatsAppError('Message text is required', 'INVALID_MESSAGE', 400);
  }

  const digits = normalizeNumber(number);
  if (digits.length < 8 || digits.length > 15) {
    throw new WhatsAppError('Invalid phone number', 'INVALID_NUMBER', 400);
  }

  const numberId = await client.getNumberId(digits);
  if (!numberId) {
    throw new WhatsAppError(`${digits} is not registered on WhatsApp`, 'NOT_ON_WHATSAPP', 404);
  }

  const sent = await client.sendMessage(numberId._serialized, message, options);
  return {
    id: sent.id._serialized,
    to: numberId._serialized,
    timestamp: sent.timestamp,
  };
}

module.exports = {
  STATUS,
  WhatsAppError,
  whatsappEvents,
  initializeWhatsApp,
  getWhatsAppStatus,
  getQrCode,
  isWhatsAppReady,
  sendWhatsAppMessage,
  logoutWhatsApp,
  shutdownWhatsApp,
};
