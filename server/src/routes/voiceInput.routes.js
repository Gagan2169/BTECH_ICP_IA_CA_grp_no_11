const express = require('express');
const { Router } = express;
const { processVoiceInput } = require('../controllers/voiceInput.controller');
const { requireAuth } = require('../middleware/auth.middleware');

const router = Router();

router.post(
  '/',
  requireAuth,
  express.raw({
    type: ['audio/*', 'application/octet-stream'],
    limit: '25mb',
  }),
  processVoiceInput,
);

module.exports = router;
