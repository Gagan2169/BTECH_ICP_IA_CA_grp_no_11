const { Router } = require('express');
const { z } = require('zod');
const { processChatInput } = require('../controllers/chatInput.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate');

const chatInputSchema = z
  .object({
    text: z.string().trim().min(1).max(1000),
    idempotencyKey: z.string().uuid(),
  })
  .strict();

const router = Router();

router.post('/', requireAuth, validate(chatInputSchema), processChatInput);

module.exports = router;
