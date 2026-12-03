
const { Router } = require('express');
const { z } = require('zod');

const { config } = require('../config/env');

const {
  requireAuth,
} = require('../middleware/auth.middleware');

const validate = require('../middleware/validate');

const AppError = require('../utils/AppError');

const {
  sendSuccess,
} = require('../utils/apiResponse');

const {
  getActivity,
} = require('../services/whatsappActivity.service');

const whatsapp = require('./wa.client');


/**
 * Administrative WhatsApp routes.
 *
 * These routes allow the owner to manage and monitor
 * the WhatsApp bot connection.
 *
 * Available operations:
 *
 * 1. Check WhatsApp connection status.
 * 2. View recent WhatsApp activity.
 * 3. Send a test message.
 * 4. Retrieve the WhatsApp QR code.
 * 5. Start the WhatsApp client.
 * 6. Request a phone-number pairing code.
 * 7. Cancel a pairing attempt.
 * 8. Log out from WhatsApp.
 *
 * Every route is protected by requireAuth.
 *
 * QR codes, pairing codes, and WhatsApp session information
 * are private and must never be publicly accessible.
 */


// --------------------------------------------------
// ROUTER INITIALIZATION
// --------------------------------------------------

const router = Router();


// --------------------------------------------------
// AUTHENTICATION MIDDLEWARE
// --------------------------------------------------

/**
 * Require authentication before allowing access
 * to any WhatsApp administrative endpoint.
 */

router.use(requireAuth);


// --------------------------------------------------
// DISABLE RESPONSE CACHING
// --------------------------------------------------

/**
 * QR codes and pairing codes are temporary credentials.
 *
 * They should not be stored in browser or proxy caches.
 *
 * Cache-Control: no-store prevents caching of responses.
 */

router.use((req, res, next) => {

  res.set('Cache-Control', 'no-store');

  next();

});


// --------------------------------------------------
// GET WHATSAPP STATUS
// --------------------------------------------------

/**
 * GET /api/v1/whatsapp/status
 *
 * Returns the current WhatsApp connection status.
 *
 * The response includes information such as:
 * - Connection status
 * - Linked WhatsApp account
 * - QR availability
 * - Connection time
 * - Last error
 * - Reconnection attempts
 */

router.get('/status', (req, res) => {

  return sendSuccess(
    res,
    {
      whatsapp: whatsapp.getWhatsAppStatus(),
    },
    'Success',
  );

});


// --------------------------------------------------
// GET WHATSAPP ACTIVITY
// --------------------------------------------------

/**
 * GET /api/v1/whatsapp/activity
 *
 * Returns recent WhatsApp activity from stored logs.
 *
 * This includes information about:
 * - The last received message.
 * - The last successfully processed message.
 *
 * Activity is retrieved for the authenticated owner.
 */

router.get('/activity', async (req, res) => {

  // Get the activity information for the logged-in owner.
  const activity = await getActivity(req.owner.id);

  return sendSuccess(
    res,
    activity,
    'Success',
  );

});


// --------------------------------------------------
// TEST MESSAGE VALIDATION SCHEMA
// --------------------------------------------------

/**
 * Defines the validation rules for sending
 * a WhatsApp test message.
 *
 * to:
 * Optional recipient phone number.
 *
 * text:
 * Optional message text.
 *
 * strict():
 * Rejects additional fields that are not defined
 * in this schema.
 */

const testMessageSchema = z
  .object({

    to: z
      .string()
      .trim()
      .max(24)
      .optional(),

    text: z
      .string()
      .trim()
      .min(1, 'Message cannot be empty')
      .max(500)
      .optional(),

  })
  .strict();


// --------------------------------------------------
// SEND WHATSAPP TEST MESSAGE
// --------------------------------------------------

/**
 * POST /api/v1/whatsapp/test-message
 *
 * Sends a plain text message through the existing
 * WhatsApp client.
 *
 * The recipient number is optional.
 *
 * If no recipient is provided, the configured
 * WhatsApp owner number is used.
 *
 * This allows the owner to test the connection
 * without searching for another contact.
 */

router.post(
  '/test-message',
  validate(testMessageSchema),
  async (req, res) => {

    // Get the recipient number from the request.
    // If missing, use the configured owner number.
    const to = (
      req.body.to ||
      config.whatsappOwnerNumber ||
      ''
    ).replace(/\D/g, '');


    // Validate the recipient phone number.
    if (
      to.length < 10 ||
      to.length > 15
    ) {

      throw new AppError(
        'TEST_RECIPIENT_MISSING',
        'Send a recipient number with country code, or set WHATSAPP_OWNER_NUMBER on the server.',
        400,
      );

    }


    // Use the provided message text.
    // If no text is provided, send the default test message.
    const text = req.body.text ||
      'Munim AI test message. The WhatsApp bot is connected.';


    // Send the WhatsApp test message.
    const message = await whatsapp.sendWhatsAppMessage(
      to,
      text,
    );


    // Return the recipient, message text, and WhatsApp message ID.
    return sendSuccess(
      res,
      {
        to,
        text,
        messageId: message?.id?._serialized ?? null,
      },
      'Test message sent',
    );

  },
);


// --------------------------------------------------
// GET WHATSAPP QR CODE
// --------------------------------------------------

/**
 * GET /api/v1/whatsapp/qr
 *
 * Returns the current WhatsApp QR code.
 *
 * The owner can scan this QR code using:
 *
 * WhatsApp → Linked devices → Link a device
 *
 * If no QR code is available, a not-found error
 * is returned with the current connection status.
 */

router.get('/qr', (req, res) => {

  // Retrieve the current QR code.
  const qr = whatsapp.getWhatsAppQr();


  // Check whether a QR code is available.
  if (!qr) {

    throw AppError.notFound(
      'WHATSAPP_QR_UNAVAILABLE',
      `No QR code available. WhatsApp status is "${whatsapp.getWhatsAppStatus().status}".`,
    );

  }


  // Return the QR code and its generation details.
  return sendSuccess(
    res,
    {
      qr: qr.dataUrl,
      generatedAt: qr.generatedAt,
      status: qr.status,
    },
    'Scan this QR code from WhatsApp → Linked devices on the owner phone',
  );

});


// --------------------------------------------------
// START WHATSAPP CONNECTION
// --------------------------------------------------

/**
 * POST /api/v1/whatsapp/connect
 *
 * Starts the WhatsApp client if it is not already running.
 *
 * This endpoint is idempotent.
 *
 * Calling it multiple times does not intentionally
 * create multiple WhatsApp clients.
 */

router.post('/connect', async (req, res) => {

  // Initialize the WhatsApp client.
  const status = await whatsapp.initializeWhatsApp();


  // Check whether the client initialization returned an error.
  const started = status.status !== 'error';


  // Return the current WhatsApp status.
  return sendSuccess(
    res,
    {
      whatsapp: status,
    },
    started
      ? 'WhatsApp client is starting'
      : 'WhatsApp could not start on the server',
  );

});


// --------------------------------------------------
// REQUEST PHONE-NUMBER PAIRING CODE
// --------------------------------------------------

/**
 * POST /api/v1/whatsapp/pair
 *
 * Alternative to scanning a QR code.
 *
 * Accepts a phone number and requests an 8-character
 * WhatsApp pairing code.
 *
 * The owner enters this code using:
 *
 * WhatsApp → Linked devices → Link with phone number
 */

router.post('/pair', async (req, res) => {

  // Request the pairing code using the provided phone number.
  const pairing = await whatsapp.requestPairingCode(
    req.body?.phoneNumber,
  );


  // Return the pairing information to the owner.
  return sendSuccess(
    res,
    {
      pairing,
    },
    'Enter this code in WhatsApp → Linked devices → Link with phone number',
  );

});


// --------------------------------------------------
// CANCEL PAIRING ATTEMPT
// --------------------------------------------------

/**
 * POST /api/v1/whatsapp/pair/cancel
 *
 * Cancels the current phone-number pairing attempt.
 *
 * The WhatsApp client is returned to QR code mode.
 */

router.post('/pair/cancel', async (req, res) => {

  // Cancel the pending pairing attempt.
  const status = await whatsapp.cancelPairing();


  // Return the updated WhatsApp connection status.
  return sendSuccess(
    res,
    {
      whatsapp: status,
    },
    'Switched back to QR code mode',
  );

});


// --------------------------------------------------
// LOG OUT FROM WHATSAPP
// --------------------------------------------------

/**
 * POST /api/v1/whatsapp/logout
 *
 * Logs out the linked WhatsApp account.
 *
 * The WhatsApp session is also removed from
 * the server's LocalAuth session directory.
 */

router.post('/logout', async (req, res) => {

  // Perform the WhatsApp logout operation.
  const status = await whatsapp.logoutWhatsApp();


  // Return the updated connection status.
  return sendSuccess(
    res,
    {
      whatsapp: status,
    },
    'WhatsApp logged out',
  );

});


// --------------------------------------------------
// MODULE EXPORT
// --------------------------------------------------

/**
 * Export the router so it can be registered
 * in the main Express application.
 */

module.exports = router;
