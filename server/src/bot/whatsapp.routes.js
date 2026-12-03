const { Router } = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/apiResponse');
const whatsapp = require('./wa.client');

/**
 * Administrative WhatsApp routes.
 *
 * Every route is behind requireAuth: a QR code, a pairing code and the bot's
 * session state are owner-only information and must never be publicly readable.
 */
const router = Router();

router.use(requireAuth);

// QR and pairing codes expire within seconds; never let a proxy or browser cache them.
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

/** GET /api/v1/whatsapp/status */
router.get('/status', (req, res) =>
  sendSuccess(res, { whatsapp: whatsapp.getWhatsAppStatus() }, 'Success'),
);

/** GET /api/v1/whatsapp/qr */
router.get('/qr', (req, res) => {
  const qr = whatsapp.getWhatsAppQr();

  if (!qr) {
    throw AppError.notFound(
      'WHATSAPP_QR_UNAVAILABLE',
      `No QR code available. WhatsApp status is "${whatsapp.getWhatsAppStatus().status}".`,
    );
  }

  return sendSuccess(
    res,
    { qr: qr.dataUrl, generatedAt: qr.generatedAt, status: qr.status },
    'Scan this QR code from WhatsApp → Linked devices on the owner phone',
  );
});

/**
 * POST /api/v1/whatsapp/connect
 * Starts the client if it is not running. Idempotent: asking twice is harmless.
 */
router.post('/connect', async (req, res) => {
  const status = await whatsapp.initializeWhatsApp();
  const started = status.status !== 'error';

  return sendSuccess(
    res,
    { whatsapp: status },
    started ? 'WhatsApp client is starting' : 'WhatsApp could not start on the server',
  );
});

/**
 * POST /api/v1/whatsapp/pair { phoneNumber }
 * Alternative to scanning: returns an 8-character code for
 * WhatsApp → Linked devices → Link with phone number.
 */
router.post('/pair', async (req, res) => {
  const pairing = await whatsapp.requestPairingCode(req.body?.phoneNumber);

  return sendSuccess(
    res,
    { pairing },
    'Enter this code in WhatsApp → Linked devices → Link with phone number',
  );
});

/**
 * POST /api/v1/whatsapp/pair/cancel
 * Drops a pending pairing attempt and puts the client back into QR mode.
 */
router.post('/pair/cancel', async (req, res) => {
  const status = await whatsapp.cancelPairing();
  return sendSuccess(res, { whatsapp: status }, 'Switched back to QR code mode');
});

/** POST /api/v1/whatsapp/logout */
router.post('/logout', async (req, res) => {
  const status = await whatsapp.logoutWhatsApp();
  return sendSuccess(res, { whatsapp: status }, 'WhatsApp logged out');
});

module.exports = router;
