const { Router } = require('express');
const { z } = require('zod');
const {
  listContactEntries,
  createContactEntry,
  undoEntry,
  searchEntries,
  getDashboard,
} = require('../controllers/ledger.controller');
const { ENTRY_TYPES } = require('../models/Entry');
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

/**
 * Query strings arrive as text; `validatedQuery` keeps Express 5's req.query
 * getter untouched while giving the controller typed values.
 */
const searchQuerySchema = z
  .object({
    search: z.string().trim().max(120).optional(),
    type: z.enum(Object.values(ENTRY_TYPES)).optional(),
    amountPaise: z.coerce.number().int().positive().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
    sort: z.enum(['newest', 'oldest']).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
    contactId: z.string().trim().min(1).optional(),
  })
  .strip();

const router = Router();

// Mounted at the root of /api/v1 so both /contacts/:id/entries and /entries/:id/undo
// live in one ledger router.
router.get('/dashboard', requireAuth, getDashboard);
router.get(
  '/entries',
  requireAuth,
  validate(searchQuerySchema, 'query', 'validatedQuery'),
  searchEntries,
);
router.get('/contacts/:id/entries', requireAuth, listContactEntries);
router.post('/contacts/:id/entries', requireAuth, validate(createEntrySchema), createContactEntry);
router.post('/entries/:id/undo', requireAuth, undoEntry);

module.exports = router;
