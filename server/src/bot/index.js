/**
 * WhatsApp bot (Member 3) — public entry point for the rest of the backend.
 *
 * The implementation lives in this folder:
 *   wa.client.js        the single whatsapp-web.js client (QR, pairing, status, send, reconnect)
 *   filters.js          what the bot is allowed to act on
 *   replies.js          outgoing wording
 *   messageHandler.js   text/voice → processor → reply (no database access)
 *   whatsapp.routes.js  owner-only admin routes (connect, qr, pair, logout)
 *
 * Member 2 plugs the AI in with configureProcessors(). Those processors are the
 * only place that should call ledger.service.applyTransaction(); the bot itself
 * never writes entries.
 */
const {
  STATUS,
  initializeWhatsApp,
  getWhatsAppStatus,
  getWhatsAppQr,
  requestPairingCode,
  sendWhatsAppMessage,
  logoutWhatsApp,
  shutdownWhatsApp,
  configureProcessors,
  isReady,
} = require('./wa.client');

module.exports = {
  STATUS,
  initializeWhatsApp,
  getWhatsAppStatus,
  getWhatsAppQr,
  requestPairingCode,
  sendWhatsAppMessage,
  logoutWhatsApp,
  shutdownWhatsApp,
  configureProcessors,
  isReady,
};
