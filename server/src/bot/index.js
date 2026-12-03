/**
 * WhatsApp bot entry point — owned by Member 3.
 *
 * Intentionally inactive. When the bot lands, it should validate the incoming
 * message and call services/ledger.service.applyTransaction() with:
 *   { ownerId, contactId, type, amountPaise, source: 'WHATSAPP', externalId }
 * `externalId` makes retried webhook deliveries idempotent.
 */
const BOT_ENABLED = false;

module.exports = { BOT_ENABLED };
