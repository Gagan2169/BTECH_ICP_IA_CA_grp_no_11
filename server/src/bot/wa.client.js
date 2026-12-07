
const fs = require('node:fs');
const path = require('node:path');

const { Client, LocalAuth } = require('whatsapp-web.js');
const QRCode = require('qrcode');

const { config } = require('../config/env');
const AppError = require('../utils/AppError');

const {
  createMessageFilter,
  getMessageId,
  normalizeNumber,
  REASONS,
} = require('./filters');

const {
  createMessageHandler,
} = require('./messageHandler');
const {
  resolvePhoneNumber,
  isSelfChatMessage,
} = require('./messageIdentity');

const replies = require('./replies');


/**
 * Owns the single whatsapp-web.js client for the process.
 *
 * Only this file communicates directly with WhatsApp.
 *
 * It exposes the following functions:
 *
 *   initializeWhatsApp()
 *   getWhatsAppStatus()
 *   getWhatsAppQr()
 *   requestPairingCode()
 *   cancelPairing()
 *   sendWhatsAppMessage(number, message)
 *   logoutWhatsApp()
 *   shutdownWhatsApp()
 *   configureProcessors({ processTextCommand, processVoiceNote })
 *
 * The server registers AI and ledger processors through
 * configureProcessors().
 *
 * This WhatsApp client itself does not parse messages
 * or write directly to MongoDB.
 */


// --------------------------------------------------
// WHATSAPP CONNECTION STATUS
// --------------------------------------------------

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


// --------------------------------------------------
// RECONNECTION CONFIGURATION
// --------------------------------------------------

// Delay between reconnection attempts.
// The delay increases gradually and is capped at two minutes.

const RECONNECT_DELAYS_MS = [
  5000,
  15000,
  30000,
  60000,
  120000,
];


// --------------------------------------------------
// WHATSAPP CLIENT STATE
// --------------------------------------------------

let client = null;

let status = STATUS.NOT_INITIALIZED;

let currentQrDataUrl = null;

let qrGeneratedAt = null;

let connectedAt = null;

let lastError = null;

let whatsappState = null;
let incomingEventCount = 0;
let ignoredMessageCount = 0;
let lastIgnoredMessage = null;

const recordIgnoredMessage = (reason) => {
  ignoredMessageCount += 1;
  lastIgnoredMessage = {
    reason,
    receivedAt: new Date().toISOString(),
  };
};

/**
 * Stores the pending phone-number pairing information.
 *
 * Structure:
 * {
 *   code,
 *   phone,
 *   requestedAt
 * }
 */

let pairing = null;


// Reconnection tracking variables.

let reconnectAttempt = 0;

let reconnectTimer = null;


// Prevents multiple simultaneous initialization attempts.

let isStarting = false;


// Prevents reconnection while the application is shutting down.

let isShuttingDown = false;

const BOT_SENT_MESSAGE_TTL_MS = 5 * 60 * 1000;
const botSentMessageIds = new Map();
const PENDING_BOT_MESSAGE_TTL_MS = 30 * 1000;
const pendingBotMessages = new Map();

const pendingMessageKey = (chatId, body) => JSON.stringify([
  normalizeNumber(chatId),
  String(body),
]);

const removePendingBotMessage = (pending) => {
  const entries = pendingBotMessages.get(pending.key);
  if (!entries) return;

  const remaining = entries.filter((entry) => entry !== pending.entry);
  if (remaining.length) pendingBotMessages.set(pending.key, remaining);
  else pendingBotMessages.delete(pending.key);
  clearTimeout(pending.entry.timer);
};

const rememberPendingBotMessage = (chatId, body) => {
  const key = pendingMessageKey(chatId, body);
  const entry = { expiresAt: Date.now() + PENDING_BOT_MESSAGE_TTL_MS };
  const entries = pendingBotMessages.get(key) ?? [];
  entries.push(entry);
  pendingBotMessages.set(key, entries);

  entry.timer = setTimeout(
    () => removePendingBotMessage({ key, entry }),
    PENDING_BOT_MESSAGE_TTL_MS,
  );
  entry.timer.unref?.();

  return { key, entry };
};

const consumePendingBotMessage = (message) => {
  const key = pendingMessageKey(message.to, message.body);
  const entries = pendingBotMessages.get(key);
  if (!entries) return false;

  while (entries.length) {
    const entry = entries.shift();
    clearTimeout(entry.timer);
    if (entry.expiresAt >= Date.now()) {
      if (entries.length) pendingBotMessages.set(key, entries);
      else pendingBotMessages.delete(key);
      return true;
    }
  }

  pendingBotMessages.delete(key);
  return false;
};

const rememberBotSentMessage = (message) => {
  const messageId = getMessageId(message);
  if (!messageId) return;

  const cutoff = Date.now() - BOT_SENT_MESSAGE_TTL_MS;
  for (const [id, sentAt] of botSentMessageIds) {
    if (sentAt < cutoff) botSentMessageIds.delete(id);
  }
  botSentMessageIds.set(messageId, Date.now());
};

const consumeBotSentMessage = (message) => {
  const messageId = getMessageId(message);
  if (!messageId || !botSentMessageIds.has(messageId)) return false;

  const sentAt = botSentMessageIds.get(messageId);
  botSentMessageIds.delete(messageId);
  return Date.now() - sentAt <= BOT_SENT_MESSAGE_TTL_MS;
};


// --------------------------------------------------
// AI PROCESSOR REGISTRATION
// --------------------------------------------------

/**
 * These processors are registered by server.js.
 *
 * Member 2 can provide:
 * - processTextCommand
 * - processVoiceNote
 *
 * Until the processors are connected, the bot sends
 * a default response to incoming messages.
 */

const processors = {
  processTextCommand: null,
  processVoiceNote: null,
};


// --------------------------------------------------
// MESSAGE FILTER
// --------------------------------------------------

/**
 * Creates the message filter using the configured
 * WhatsApp owner number.
 *
 * The filter checks whether incoming messages are
 * allowed to be processed by the bot.
 */

const messageFilter = createMessageFilter({
  ownerNumber: config.whatsappOwnerNumber,
});


// --------------------------------------------------
// MESSAGE HANDLER
// --------------------------------------------------

/**
 * Creates the handler responsible for processing
 * incoming WhatsApp text messages and voice notes.
 */

const messageHandler = createMessageHandler({

  // Function used to send WhatsApp replies.
  sendMessage: (to, text) => {
    return sendWhatsAppMessage(to, text);
  },

  // Directory where incoming voice notes are stored.
  mediaDirectory: config.whatsappMediaPath,

  // Voice notes are retained for the Voice Logs feature.
  // They are served only through the authenticated audio endpoint.
  keepAudioFiles: true,

  /**
   * Processes incoming text messages.
   *
   * If the AI processor is not connected yet,
   * return a default response.
   */
  processTextCommand: async (payload) => {

    if (processors.processTextCommand) {
      return processors.processTextCommand(payload);
    }

    return {
      handled: false,
      reply: replies.aiNotConnected(),
    };
  },


  /**
   * Processes incoming voice notes.
   *
   * If speech-to-text or the AI processor is not
   * connected yet, return a default response.
   */
  processVoiceNote: async (payload) => {

    if (processors.processVoiceNote) {
      return processors.processVoiceNote(payload);
    }

    return {
      handled: false,
      reply: replies.voiceAiNotConnected(),
    };
  },

});


// --------------------------------------------------
// CONNECTION CHECK
// --------------------------------------------------

/**
 * Returns true only when the WhatsApp client
 * is fully connected and ready.
 */

const isReady = () => {
  return status === STATUS.READY && Boolean(client);
};


// --------------------------------------------------
// GET WHATSAPP STATUS
// --------------------------------------------------

/**
 * Returns the current WhatsApp connection information.
 *
 * This information can be used by dashboard APIs
 * to display connection status and account details.
 */

const getWhatsAppStatus = () => {
  const linkedNumber = client?.info?.wid?.user ?? null;
  const selfChatEnabled = Boolean(
    status === STATUS.READY &&
    config.whatsappOwnerNumber &&
    normalizeNumber(linkedNumber) === config.whatsappOwnerNumber,
  );

  return {
    status,

    connected: status === STATUS.READY,

    clientInitialized: Boolean(client),

    // WhatsApp account number linked to this server.
    linkedNumber,

    selfChatEnabled,

    // Display name of the linked WhatsApp account.
    linkedName: client?.info?.pushname ?? null,

    // Platform used by the connected WhatsApp account.
    platform: client?.info?.platform ?? null,

    // Indicates whether the owner number is configured.
    ownerConfigured: Boolean(config.whatsappOwnerNumber),

    incomingEventCount,
    ignoredMessageCount,
    lastIgnoredMessage,

    // Indicates whether a QR code is currently available.
    qrAvailable: Boolean(currentQrDataUrl),

    qrGeneratedAt,

    connectedAt,

    whatsappState,

    lastError,

    pairing,

    reconnectAttempt,
  };

};


// --------------------------------------------------
// GET WHATSAPP QR CODE
// --------------------------------------------------

/**
 * Returns the QR code as a data URL.
 *
 * Returns null when no QR code is currently available.
 */

const getWhatsAppQr = () => {

  if (!currentQrDataUrl) {
    return null;
  }

  return {
    dataUrl: currentQrDataUrl,
    generatedAt: qrGeneratedAt,
    status,
  };

};


// --------------------------------------------------
// CREATE WHATSAPP SESSION DIRECTORY
// --------------------------------------------------

/**
 * Creates the directory used by LocalAuth
 * to store WhatsApp session information.
 *
 * recursive: true prevents errors if the directory
 * already exists.
 */

const ensureSessionDirectory = () => {

  fs.mkdirSync(
    config.whatsappSessionPath,
    {
      recursive: true,
    },
  );

};


// --------------------------------------------------
// CLEAR RECONNECTION TIMER
// --------------------------------------------------

/**
 * Clears any scheduled reconnection attempt.
 */

const clearReconnectTimer = () => {

  if (reconnectTimer) {

    clearTimeout(reconnectTimer);

    reconnectTimer = null;

  }

};


// --------------------------------------------------
// DESTROY WHATSAPP CLIENT
// --------------------------------------------------

/**
 * Safely destroys the active WhatsApp client.
 *
 * The client reference is cleared before destruction
 * so that other operations do not use an old client.
 */

const destroyClient = async () => {

  if (!client) {
    return;
  }

  const active = client;

  client = null;

  try {

    await active.destroy();

  } catch {

    // The client may already be destroyed.
    // No additional cleanup is required.

  }

};


// --------------------------------------------------
// SEND WHATSAPP MESSAGE
// --------------------------------------------------

/**
 * Sends a text message through WhatsApp.
 *
 * Throws a 503 AppError when WhatsApp is not ready.
 * This prevents messages from being silently dropped.
 */

const sendWhatsAppMessage = async (number, message) => {

  // Make sure WhatsApp is connected before sending.
  if (!isReady()) {

    throw new AppError(
      'WHATSAPP_NOT_READY',
      `WhatsApp is not connected (status: ${status})`,
      503,
    );

  }

  // Convert the receiver number into a WhatsApp chat ID.
  //
  // If the number already contains '@', use it directly.
  // Otherwise, normalize the number and append '@c.us'.

  const chatId = String(number).includes('@')
    ? String(number)
    : `${normalizeNumber(number)}@c.us`;

  // Send the message using the active WhatsApp client.
  const content = String(message);
  const pending = rememberPendingBotMessage(chatId, content);
  try {
    const sent = await client.sendMessage(chatId, content);
    if (sent) rememberBotSentMessage(sent);
    else removePendingBotMessage(pending);
    return sent;
  } catch (error) {
    removePendingBotMessage(pending);
    throw error;
  }

};


// --------------------------------------------------
// SCHEDULE AUTOMATIC RECONNECTION
// --------------------------------------------------

/**
 * Schedules a reconnection attempt when WhatsApp
 * becomes disconnected.
 *
 * Reconnection is skipped when:
 * - The application is shutting down.
 * - WhatsApp authentication has failed.
 */

const scheduleReconnect = () => {

  if (
    isShuttingDown ||
    status === STATUS.AUTH_FAILURE
  ) {
    return;
  }

  // Select the delay for the current reconnection attempt.
  // The maximum delay is the last value in the array.

  const delay = RECONNECT_DELAYS_MS[
    Math.min(
      reconnectAttempt,
      RECONNECT_DELAYS_MS.length - 1,
    )
  ];

  reconnectAttempt += 1;

  // Remove any previously scheduled timer.
  clearReconnectTimer();

  console.log(
    `  ↻ WhatsApp reconnecting in ${Math.round(delay / 1000)}s (attempt ${reconnectAttempt})`,
  );

  // Schedule the reconnection.
  reconnectTimer = setTimeout(async () => {

    reconnectTimer = null;

    if (isShuttingDown) {
      return;
    }

    // Destroy the previous client before creating a new one.
    await destroyClient();

    await initializeWhatsApp();

  }, delay);


  // Allow Node.js to exit even if this timer is still pending.
  if (typeof reconnectTimer.unref === 'function') {
    reconnectTimer.unref();
  }

};


// --------------------------------------------------
// HANDLE INCOMING WHATSAPP MESSAGE
// --------------------------------------------------

/**
 * Checks and processes an incoming WhatsApp message.
 *
 * The message filter decides whether the message
 * is allowed to be processed.
 */

const handleIncomingMessage = async (message, options = {}) => {
  incomingEventCount += 1;

  // Evaluate the incoming message.
  const decision = messageFilter.evaluate(message, options);

  // Ignore messages that do not pass the filter.
  if (!decision.accepted) {
    recordIgnoredMessage(decision.reason);

    console.log(
      `  ⤫ WhatsApp message ignored: ${decision.reason}`,
    );

    return;
  }

  // Pass the accepted message to the message handler.
  const result = await messageHandler.handle({

    message,

    kind: decision.kind,

    messageId: decision.messageId,

    senderNumber: options.verifiedSenderNumber ?? normalizeNumber(
      message.fromMe ? message.to || '' : message.from || '',
    ),

  });

  // Log the processing result.
  console.log(
    `  ✔ WhatsApp ${decision.kind} from ${normalizeNumber(message.from)} → ${result.outcome}`,
  );

};


// --------------------------------------------------
// ATTACH WHATSAPP CLIENT EVENTS
// --------------------------------------------------

/**
 * Registers all WhatsApp client event listeners.
 *
 * These events handle:
 * - QR generation
 * - Authentication
 * - Successful connection
 * - Authentication failures
 * - Disconnections
 * - Client errors
 * - Incoming messages
 */

const attachClientEvents = (waClient) => {


  // ----------------------------------------------
  // QR CODE EVENT
  // ----------------------------------------------

  waClient.on('qr', async (qr) => {

    try {

      // Convert the QR string into a data URL.
      // The dashboard can display this without saving
      // the QR code as a physical image file.

      currentQrDataUrl = await QRCode.toDataURL(
        qr,
        {
          margin: 1,
          width: 320,
        },
      );

      qrGeneratedAt = new Date().toISOString();

      status = STATUS.QR_READY;

      console.log(
        '  ◇ WhatsApp QR ready. Open GET /api/v1/whatsapp/qr (authenticated) to scan it.',
      );

    } catch (error) {

      status = STATUS.ERROR;

      lastError = `QR generation failed: ${error.message}`;

      console.error(`  ✖ ${lastError}`);

    }

  });


  // ----------------------------------------------
  // AUTHENTICATED EVENT
  // ----------------------------------------------

  waClient.on('authenticated', () => {

    status = STATUS.AUTHENTICATED;

    // Clear the QR because authentication succeeded.
    currentQrDataUrl = null;

    qrGeneratedAt = null;

    pairing = null;

    lastError = null;

    console.log('  ✔ WhatsApp authenticated');

  });


  // ----------------------------------------------
  // READY EVENT
  // ----------------------------------------------

  waClient.on('ready', () => {

    status = STATUS.READY;

    connectedAt = new Date().toISOString();

    pairing = null;

    lastError = null;

    // Reset the reconnection counter after a successful connection.
    reconnectAttempt = 0;

    console.log(
      `  ✔ WhatsApp ready${config.whatsappOwnerNumber ? '' : ' (⚠ WHATSAPP_OWNER_NUMBER is empty — all senders are ignored)'}`,
    );

  });


  // ----------------------------------------------
  // AUTHENTICATION FAILURE EVENT
  // ----------------------------------------------

  waClient.on('auth_failure', (message) => {

    status = STATUS.AUTH_FAILURE;

    lastError = `Authentication failed: ${message || 'unknown reason'}`;

    console.error(
      `  ✖ ${lastError}. Delete the session (POST /api/v1/whatsapp/logout) and restart.`,
    );

  });


  // ----------------------------------------------
  // DISCONNECTED EVENT
  // ----------------------------------------------

  waClient.on('disconnected', (reason) => {

    status = STATUS.DISCONNECTED;

    lastError = `Disconnected: ${reason || 'unknown reason'}`;

    connectedAt = null;

    console.warn(`  ⚠ ${lastError}`);

    // Try to reconnect automatically.
    scheduleReconnect();

  });


  // ----------------------------------------------
  // CHANGE STATE EVENT
  // ----------------------------------------------

  waClient.on('change_state', (state) => {

    whatsappState = state;

  });


  // ----------------------------------------------
  // ERROR EVENT
  // ----------------------------------------------

  waClient.on('error', (error) => {

    status = STATUS.ERROR;

    lastError = error?.message || String(error);

    console.error(
      `  ✖ WhatsApp client error: ${lastError}`,
    );

  });


  // ----------------------------------------------
  // INCOMING MESSAGE EVENT
  // ----------------------------------------------

  // The message event is for incoming messages; outgoing self-chat commands
  // are handled through message_create below.

  waClient.on('message', (message) => {
    const processIncomingMessage = async () => {
      let verifiedSenderNumber = null;
      try {
        verifiedSenderNumber = await resolvePhoneNumber(waClient, message.from);
      } catch (error) {
        console.error(`  ✖ WhatsApp message handling crashed: ${error.message}`);
      }

      await handleIncomingMessage(message, { verifiedSenderNumber });
    };

    processIncomingMessage().catch((error) => {
      console.error(`  ✖ WhatsApp message handling crashed: ${error.message}`);
    });
  });

  // The message event excludes messages sent by this account. Accept only
  // self-chat commands when the configured owner is the linked account.
  waClient.on('message_create', (message) => {
    if (!message.fromMe) return;

    if (consumeBotSentMessage(message) || consumePendingBotMessage(message)) return;

    isSelfChatMessage(message)
      .then(async (isSelfChat) => {
        if (!isSelfChat) return;

        const linkedNumber = normalizeNumber(waClient.info?.wid?.user);
        const ownerNumber = normalizeNumber(config.whatsappOwnerNumber);
        if (linkedNumber && linkedNumber === ownerNumber) {
          await handleIncomingMessage(message, {
            ownerSelfChat: true,
            verifiedSenderNumber: linkedNumber,
          });
          return;
        }

        incomingEventCount += 1;
        recordIgnoredMessage(
          ownerNumber ? REASONS.UNAUTHORIZED_SENDER : REASONS.OWNER_NOT_CONFIGURED,
        );
      })
      .catch((error) => {
        console.error(`  ✖ WhatsApp self-chat check failed: ${error.message}`);
      });
  });

};


// --------------------------------------------------
// INITIALIZE WHATSAPP CLIENT
// --------------------------------------------------

/**
 * Starts Puppeteer and connects to WhatsApp.
 *
 * LocalAuth reuses the previously saved session
 * when one is available.
 *
 * This function returns the current status instead
 * of throwing, allowing the API server to continue
 * running even if WhatsApp cannot start.
 */

const initializeWhatsApp = async () => {

  // Prevent duplicate initialization attempts.
  if (isStarting || client) {
    return getWhatsAppStatus();
  }

  isStarting = true;

  status = STATUS.INITIALIZING;

  lastError = null;


  // Warn when the owner number is missing.
  if (!config.whatsappOwnerNumber) {

    console.warn(
      '  ⚠ WHATSAPP_OWNER_NUMBER is empty. The bot will connect but ignore every incoming message.',
    );

  }


  try {

    // Ensure the LocalAuth session directory exists.
    ensureSessionDirectory();


    // Create a new WhatsApp client.
    client = new Client({

      // LocalAuth stores the login session locally.
      authStrategy: new LocalAuth({
        dataPath: config.whatsappSessionPath,
      }),

      // Puppeteer browser configuration.
      puppeteer: {

        headless: true,

        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
        ],

      },

    });


    // Register all WhatsApp event listeners.
    attachClientEvents(client);


    // Start the WhatsApp client.
    await client.initialize();

  } catch (error) {

    status = STATUS.ERROR;

    lastError = error?.message || String(error);

    console.error(
      `  ✖ WhatsApp failed to start: ${lastError}`,
    );

    await destroyClient();

  } finally {

    // Allow future initialization attempts.
    isStarting = false;

  }


  return getWhatsAppStatus();

};


// --------------------------------------------------
// REQUEST WHATSAPP PAIRING CODE
// --------------------------------------------------

/**
 * Alternative to scanning the QR code.
 *
 * Requests an 8-character pairing code that the owner
 * enters in WhatsApp → Linked devices → Link with phone number.
 *
 * This must be called while the client is still
 * displaying a QR code.
 */

const requestPairingCode = async (phoneNumber) => {

  // Convert the phone number into digits only.
  const digits = String(phoneNumber ?? '').replace(/\D/g, '');


  // Validate the international phone number.
  if (
    digits.length < 10 ||
    digits.length > 15
  ) {

    throw new AppError(
      'INVALID_PHONE_NUMBER',
      'Send the number in international format, digits only (for example 919876543210).',
      400,
    );

  }


  // Make sure the WhatsApp client has been started.
  if (!client) {

    throw new AppError(
      'WHATSAPP_NOT_STARTED',
      'WhatsApp is not running on the server yet. Start it first.',
      409,
    );

  }


  // A pairing code is not required if already connected.
  if (status === STATUS.READY) {

    throw new AppError(
      'WHATSAPP_ALREADY_CONNECTED',
      'WhatsApp is already connected.',
      409,
    );

  }


  // Check whether the installed whatsapp-web.js version
  // supports requesting a pairing code.
  if (typeof client.requestPairingCode !== 'function') {

    throw new AppError(
      'PAIRING_UNSUPPORTED',
      'This whatsapp-web.js build cannot request a pairing code.',
      501,
    );

  }


  try {

    // Request the pairing code from WhatsApp.
    const code = await client.requestPairingCode(digits);

    // Store the pairing details.
    pairing = {
      code,
      phone: digits,
      requestedAt: new Date().toISOString(),
    };

    console.log(
      `  ◇ WhatsApp pairing code requested for ${digits}`,
    );

    return pairing;

  } catch (error) {

    throw new AppError(
      'PAIRING_FAILED',
      `WhatsApp refused the pairing request: ${error.message}`,
      502,
    );

  }

};


// --------------------------------------------------
// CANCEL PAIRING CODE
// --------------------------------------------------

/**
 * Cancels an active pairing-code attempt.
 *
 * Pairing mode stops the QR code from rotating.
 * Therefore, switching back to QR authentication
 * needs to be handled explicitly.
 */

const cancelPairing = async () => {

  // If pairing is unsupported or no client exists,
  // clear the pairing information and return the status.
  if (
    !client ||
    typeof client.cancelPairingCode !== 'function'
  ) {

    pairing = null;

    return getWhatsAppStatus();

  }


  try {

    // Ask WhatsApp to cancel the pairing attempt.
    await client.cancelPairingCode();

  } catch (error) {

    console.warn(
      `  ⚠ Could not cancel the pairing session: ${error.message}`,
    );

  }


  // Clear the stored pairing information.
  pairing = null;


  // Return to QR mode when the client is not connected.
  if (status !== STATUS.READY) {
    status = STATUS.QR_READY;
  }


  return getWhatsAppStatus();

};


// --------------------------------------------------
// LOGOUT WHATSAPP
// --------------------------------------------------

/**
 * Logs out the WhatsApp account and deletes
 * the saved LocalAuth session from disk.
 *
 * This ensures that the previous login session
 * cannot be reused after logout.
 */

const logoutWhatsApp = async () => {

  // Stop any pending reconnection attempts.
  isShuttingDown = true;

  clearReconnectTimer();


  try {

    if (client) {

      try {

        // Log out from WhatsApp.
        await client.logout();

      } catch {

        // The client may already be logged out
        // or may never have connected.

      }


      // Destroy the WhatsApp client.
      await client.destroy().catch(() => {});

    }

  } finally {

    // Clear the client reference.
    client = null;

    status = STATUS.LOGGED_OUT;

    currentQrDataUrl = null;

    qrGeneratedAt = null;

    connectedAt = null;

    whatsappState = null;

    pairing = null;

    reconnectAttempt = 0;

    lastError = null;


    // Delete the saved WhatsApp session directory.
    try {

      fs.rmSync(
        config.whatsappSessionPath,
        {
          recursive: true,
          force: true,
        },
      );

    } catch (error) {

      console.warn(
        `  ⚠ Could not delete the WhatsApp session directory: ${error.message}`,
      );

    }


    // Allow future WhatsApp initialization.
    isShuttingDown = false;

  }


  console.log('  ✔ WhatsApp session cleared');

  return getWhatsAppStatus();

};


// --------------------------------------------------
// GRACEFUL WHATSAPP SHUTDOWN
// --------------------------------------------------

/**
 * Gracefully closes the WhatsApp client.
 *
 * Used by server.js when the application receives
 * SIGINT or SIGTERM.
 */

const shutdownWhatsApp = async () => {

  isShuttingDown = true;

  // Cancel any pending reconnection timer.
  clearReconnectTimer();

  // Destroy the active WhatsApp client.
  await destroyClient();

  console.log('  ✔ WhatsApp client closed');

};


// --------------------------------------------------
// CONFIGURE AI PROCESSORS
// --------------------------------------------------

/**
 * Member 2 integration hook.
 *
 * Allows the server to register the AI processors.
 *
 * Passing either function replaces the default
 * "not connected yet" response.
 *
 * Both processors receive the payload described
 * in messageHandler.js.
 */

const configureProcessors = (next = {}) => {

  // Register the text-message processor.
  if (typeof next.processTextCommand === 'function') {

    processors.processTextCommand = next.processTextCommand;

  }


  // Register the voice-note processor.
  if (typeof next.processVoiceNote === 'function') {

    processors.processVoiceNote = next.processVoiceNote;

  }


  // Return the currently registered processors.
  return {
    ...processors,
  };

};


// --------------------------------------------------
// MODULE EXPORTS
// --------------------------------------------------

/**
 * Export the WhatsApp client functions so they
 * can be used by routes and other server modules.
 */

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

  // Expose the media directory for other server modules.
  whatsappMediaPath: config.whatsappMediaPath,

};
