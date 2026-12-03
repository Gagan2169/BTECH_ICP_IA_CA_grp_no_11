const { Router } = require('express');
const { z } = require('zod');
const {
  listActions,
  getAction,
  updateAction,
  confirmAction,
  rejectAction,
} = require('../controllers/pendingAction.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate');

const MONEY_TYPES = ['ADD_CREDIT', 'PAYMENT_RECEIVED', 'ADD_DEBIT', 'PAYMENT_MADE'];

// Same rules as a manual entry: a positive integer number of paise and a
// supported type. The ledger service re-checks both.
const proposalSchema = z
  .object({
    contactId: z.string().trim().min(1).optional(),
    type: z.enum(MONEY_TYPES, { message: 'Unsupported transaction type' }).optional(),
    amountPaise: z
      .number()
      .int('amountPaise must be a whole number of paise')
      .positive('amountPaise must be greater than zero')
      .optional(),
    note: z.string().trim().max(500).optional(),
    date: z.coerce.date().optional(),
  })
  .strict();

const editSchema = proposalSchema.refine(
  (value) => Object.keys(value).length > 0,
  'Provide at least one field to change',
);

const rejectSchema = z.object({ note: z.string().trim().max(500).optional() }).strict();

const router = Router();

router.use(requireAuth);

router.get('/', listActions);
router.get('/:id', getAction);
router.put('/:id', validate(editSchema), updateAction);
router.post('/:id/confirm', validate(proposalSchema), confirmAction);
router.post('/:id/reject', validate(rejectSchema), rejectAction);

module.exports = router;
