'use strict';

/**
 * whatsapp.routes.js
 * Express Router for managing the WhatsApp connection.
 * Mount it in your EXISTING server (do not create a new Express app):
 *
 *   app.use('/api/whatsapp', require('./bot/whatsapp.routes'));
 *
 * Endpoints:
 *   GET  /status       connection status
 *   GET  /qr           QR as JSON  { qr, qrDataUrl }
 *   GET  /qr/image     QR as PNG image
 *   GET  /qr/view      simple HTML page that auto-refreshes (open in browser)
 *   POST /connect      start / retry the connection
 *   POST /send         { "number": "919876543210", "message": "Hello" }
 *   POST /logout       log out and delete the saved session
 *
 * Security: set WA_ADMIN_API_KEY and send it as header  x-api-key: <key>
 * (for /qr/view in a browser you can use ?key=<key>).
 */

const crypto = require('crypto');
const express = require('express');

const wa = require('./wa.client');

const router = express.Router();
router.use(express.json({ limit: '20kb' }));

/* -------------------------------------------------------------------------- */
/* Auth                                                                       */
/* -------------------------------------------------------------------------- */

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest();

function requireAdminKey(req, res, next) {
  const expected = process.env.WA_ADMIN_API_KEY;

  if (!expected) {
    if (process.env.NODE_ENV === 'production') {
      return res
        .status(503)
        .json({ ok: false, error: 'WA_ADMIN_API_KEY is not configured on the server' });
    }
    return next(); // open in development only
  }

  const provided = req.get('x-api-key') || req.query.key || '';
  if (!crypto.timingSafeEqual(sha256(provided), sha256(expected))) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }
  return next();
}

router.use(requireAdminKey);

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const asyncRoute = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    const statusCode = err.statusCode || 500;
    if (statusCode >= 500) console.error('[WA:routes]', err);
    res.status(statusCode).json({
      ok: false,
      error: err.message || 'Internal error',
      code: err.code || 'WA_ERROR',
    });
  });

/* -------------------------------------------------------------------------- */
/* Routes                                                                     */
/* -------------------------------------------------------------------------- */

router.get(
  '/status',
  asyncRoute(async (req, res) => {
    res.json({ ok: true, ...wa.getWhatsAppStatus() });
  })
);

router.get(
  '/qr',
  asyncRoute(async (req, res) => {
    const { qr, qrDataUrl, updatedAt } = wa.getQrCode();
    const { status } = wa.getWhatsAppStatus();
    res.set('Cache-Control', 'no-store');
    res.json({ ok: true, status, qr, qrDataUrl, updatedAt });
  })
);

router.get(
  '/qr/image',
  asyncRoute(async (req, res) => {
    const { qrDataUrl } = wa.getQrCode();
    res.set('Cache-Control', 'no-store');
    if (!qrDataUrl) {
      return res.status(404).json({
        ok: false,
        error: 'No QR code available right now',
        status: wa.getWhatsAppStatus().status,
      });
    }
    const base64 = qrDataUrl.split(',')[1];
    res.type('png').send(Buffer.from(base64, 'base64'));
  })
);

router.get(
  '/qr/view',
  asyncRoute(async (req, res) => {
    const { status, me } = wa.getWhatsAppStatus();
    const { qrDataUrl } = wa.getQrCode();

    let body;
    if (status === wa.STATUS.READY) {
      body = `<h2>✅ WhatsApp connected</h2><p>Linked number: ${me || 'unknown'}</p>`;
    } else if (qrDataUrl) {
      body =
        '<h2>Scan with WhatsApp</h2>' +
        '<p>Settings &rarr; Linked devices &rarr; Link a device</p>' +
        `<img src="${qrDataUrl}" alt="WhatsApp QR code" width="320" height="320" />`;
    } else {
      body = `<h2>Status: ${status}</h2><p>Waiting for QR code...</p>`;
    }

    res.set('Cache-Control', 'no-store');
    res.type('html').send(
      '<!doctype html><html><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<meta http-equiv="refresh" content="5">' +
        '<title>Munim AI - WhatsApp</title></head>' +
        '<body style="font-family:system-ui,sans-serif;text-align:center;padding:2rem">' +
        `${body}<small>This page refreshes every 5 seconds.</small></body></html>`
    );
  })
);

router.post(
  '/connect',
  asyncRoute(async (req, res) => {
    const status = await wa.initializeWhatsApp();
    res.json({ ok: true, ...status });
  })
);

router.post(
  '/send',
  asyncRoute(async (req, res) => {
    const { number, message } = req.body || {};
    if (!number || !message) {
      return res
        .status(400)
        .json({ ok: false, error: '"number" and "message" are required', code: 'BAD_REQUEST' });
    }
    const result = await wa.sendWhatsAppMessage(number, message);
    return res.json({ ok: true, ...result });
  })
);

router.post(
  '/logout',
  asyncRoute(async (req, res) => {
    const status = await wa.logoutWhatsApp();
    res.json({ ok: true, ...status });
  })
);

module.exports = router;
