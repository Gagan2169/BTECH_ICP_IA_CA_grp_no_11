const { Router } = require('express');
const { z } = require('zod');
const {
  listContacts,
  createContact,
  getContact,
  updateContact,
  deleteContact,
} = require('../controllers/contact.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate');

// `.strict()` rejects unknown keys, so balancePaise can never be posted in.
const contactPayloadSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    phone: z.string().trim().max(20, 'Phone is too long').nullish(),
    aliases: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    notes: z.string().trim().max(500, 'Notes are too long').nullish(),
  })
  .strict();

const contactUpdateSchema = contactPayloadSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Provide at least one field to update');

const router = Router();

// Every contact route belongs to the authenticated owner.
router.use(requireAuth);

router.get('/', listContacts);
router.post('/', validate(contactPayloadSchema), createContact);
router.get('/:id', getContact);
router.put('/:id', validate(contactUpdateSchema), updateContact);
router.delete('/:id', deleteContact);

module.exports = router;
