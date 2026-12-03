const { Router } = require('express');
const { z } = require('zod');
const {
  listContactEntries,
  createContactEntry,
  undoEntry,
  getDashboard,
} = require('../controllers/ledger.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate');

/**
 * REVERSAL is intentionally not accepted here: reversals are only created by
 * POST /entries/:id/undo, which derives the direction from the original entry.
 */
const createEntrySchema = z
  .object({
    type: z.enum(['ADD_CREDIT', 'PAYMENT_RECEIVED', 'ADD_DEBIT', 'PAYMENT_MADE'], {
      message: 'type must be ADD_CREDIT, PAYMENT_RECEIVED, ADD_DEBIT or PAYMENT_MADE',
    }),
    amountPaise: z
      .number()
      .int('amountPaise must be a whole number of paise')
      .positive('amountPaise must be greater than zero'),
    note: z.string().trim().max(500).optional(),
    source: z.enum(['DASHBOARD', 'WHATSAPP', 'SYSTEM']).optional(),
    date: z.coerce.date().optional(),
    by: z.string().trim().max(80).optional(),
    externalId: z.string().trim().max(200).optional(),
  })
  .strict();

const router = Router();

// Mounted at the root of /api/v1 so both /contacts/:id/entries and /entries/:id/undo
// live in one ledger router.
router.get('/dashboard', requireAuth, getDashboard);
router.get('/contacts/:id/entries', requireAuth, listContactEntries);
router.post('/contacts/:id/entries', requireAuth, validate(createEntrySchema), createContactEntry);
router.post('/entries/:id/undo', requireAuth, undoEntry);

module.exports = router;
