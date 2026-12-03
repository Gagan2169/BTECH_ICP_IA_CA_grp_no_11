const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { Contact, Owner, VoiceLog } = require('../models');
const { VOICE_LOG_STATUS } = require('../models/VoiceLog');
const { PENDING_REASONS } = require('../models/PendingAction');
const { config } = require('../config/env');
const { normalizeNumber } = require('../bot/filters');
const replies = require('../bot/replies');
const ledgerService = require('./ledger.service');
const pendingActionService = require('./pendingAction.service');

/**
 * The integration point between WhatsApp, the local AI pipeline and the ledger.
 *
 *   WhatsApp message → VoiceLog → (ffmpeg → Whisper) → Ollama/Qwen → decide()
 *                   → ledger.service.applyTransaction()  or  PendingAction
 *
 * Rules kept from the existing architecture:
 *   - money is only ever written by ledgerService, never here;
 *   - a WhatsApp message id makes the post idempotent;
 *   - anything uncertain becomes a proposal for the owner, not a guess.
 */

let pipeline = null;
try {
  pipeline = require('../pipeline');
} catch (error) {
  console.warn(`  ⚠ AI pipeline unavailable: ${error.message}`);
}

const MONEY_INTENTS = ['ADD_CREDIT', 'PAYMENT_RECEIVED', 'ADD_DEBIT', 'PAYMENT_MADE'];

const REPLY = {
  aiUnavailable:
    'Message mila, lekin AI parser jawab nahi de raha. Kuch record nahi hua. Server par Ollama aur ffmpeg check karein.',
  unsupported: 'Yeh command is build me support nahi ki gayi. Kuch record nahi hua.',
  staged: 'Dashboard → Pending Actions me confirm karein.',
};

const rupees = (paise) => `₹${(Number(paise || 0) / 100).toLocaleString('en-IN')}`;
const rupeesToPaise = (amount) =>
  amount === null || amount === undefined ? null : Math.round(Number(amount) * 100);

/**
 * The bot is linked to one shop. A missing owner id is only safe to infer when
 * there is exactly one owner account.
 */
const resolveOwner = async () => {
  if (config.whatsappOwnerId) {
    if (!mongoose.Types.ObjectId.isValid(config.whatsappOwnerId)) {
      console.error('  ✖ WHATSAPP_OWNER_ID is invalid; refusing to process WhatsApp messages.');
      return null;
    }

    const owner = await Owner.findById(config.whatsappOwnerId).select('_id name').lean();
    if (!owner) {
      console.error('  ✖ WHATSAPP_OWNER_ID does not match an owner account; refusing to process WhatsApp messages.');
    }
    return owner;
  }

  const owners = await Owner.find({}).sort({ createdAt: 1 }).limit(2).select('_id name').lean();
  if (!owners.length) return null;

  if (owners.length > 1) {
    console.error(
      '  ✖ Multiple owner accounts exist. Set WHATSAPP_OWNER_ID; refusing to guess which ledger to use.',
    );
    return null;
  }

  return owners[0];
};

const createLog = async (fields) => {
  try {
    return await VoiceLog.create(fields);
  } catch (error) {
    // A redelivered message id would otherwise fail on the unique index.
    if (error.code === 11000 && fields.waMessageId) {
      const existing = await VoiceLog.findOne({
        ownerId: fields.ownerId,
        waMessageId: fields.waMessageId,
      });
      if (existing) return existing;
    }
    throw error;
  }
};

const updateLog = async (logId, set) => {
  await VoiceLog.updateOne({ _id: logId }, { $set: set });
};

const finish = async (log, status, extra, startedAt) => {
  await updateLog(log._id, {
    status,
    processedAt: new Date(),
    durationMs: Date.now() - startedAt,
    ...extra,
  });
};

/** Fixed reason codes only; the UI owns the wording. */
const mapReason = ({ decision, amountPaise }) => {
  const reasons = new Set([...(decision.reasons || []), ...(decision.missing || [])]);

  if (decision.missing?.includes('name') || decision.missing?.includes('amount')) {
    return PENDING_REASONS.MISSING_INFORMATION;
  }
  if (!amountPaise) return PENDING_REASONS.AMOUNT_UNCLEAR;
  if (reasons.has('NEW_CONTACT') || reasons.has('name')) return PENDING_REASONS.CONTACT_NOT_FOUND;
  if (reasons.has('NAME_AMBIGUOUS') || reasons.has('contact')) return PENDING_REASONS.MULTIPLE_CONTACTS;
  if (reasons.has('MULTIPLE_AMOUNTS') || reasons.has('AMOUNT_MISMATCH') || reasons.has('AMOUNT_FROM_LLM_ONLY')) {
    return PENDING_REASONS.AMOUNT_UNCLEAR;
  }
  if (reasons.has('LARGE_AMOUNT')) return PENDING_REASONS.LARGE_AMOUNT;
  if (reasons.has('NAME_WEAK_MATCH')) return PENDING_REASONS.WEAK_NAME_MATCH;
  if (reasons.has('INTENT_CONTACT_TYPE_MISMATCH') || reasons.has('SENSITIVE_ACTION')) {
    return PENDING_REASONS.AMBIGUOUS_TYPE;
  }
  return PENDING_REASONS.LOW_CONFIDENCE;
};

const createProposalFrom = async ({ owner, log, result, amountPaise }) => {
  const { decision, intent, entities } = result;

  return pendingActionService.createProposal({
    ownerId: owner._id,
    voiceLogId: log._id,
    waMessageId: log.waMessageId || null,
    senderNumber: log.senderNumber || null,
    reasonCode: mapReason({ decision, amountPaise }),
    proposed: {
      contactId: entities.contactId || null,
      contactName: entities.contactName || entities.name || null,
      type: intent,
      amountPaise,
      note: entities.note ?? '',
      date: new Date(),
    },
    extracted: {
      intent,
      name: entities.name ?? null,
      amountPaise,
      note: entities.note ?? null,
      confidence: decision.confidence ?? null,
      transcript: result.transcript?.text ?? '',
    },
    candidates: (entities.contactCandidates || [])
      .filter((candidate) => mongoose.Types.ObjectId.isValid(String(candidate.id)))
      .map((candidate) => ({
        contactId: candidate.id,
        name: candidate.name,
        score: candidate.score,
      })),
    decision: {
      action: decision.action,
      confidence: decision.confidence,
      reasons: decision.reasons || [],
      missing: decision.missing || [],
    },
  });
};

/** Read-only answers: these never write money. */
const answerBalance = async (owner, entities) => {
  if (entities.contactId) {
    const contact = await Contact.findOne({
      _id: entities.contactId,
      ownerId: owner._id,
    }).select('name balancePaise');

    if (!contact) return 'Yeh contact nahi mila.';
    if (contact.balancePaise === 0) return `${contact.name} ka hisaab barabar hai.`;
    return contact.balancePaise > 0
      ? `${contact.name} se ${rupees(contact.balancePaise)} lena hai.`
      : `${contact.name} ko ${rupees(Math.abs(contact.balancePaise))} dena hai.`;
  }

  const [totals] = await Contact.aggregate([
    { $match: { ownerId: owner._id } },
    {
      $group: {
        _id: null,
        lenaPaise: { $sum: { $cond: [{ $gt: ['$balancePaise', 0] }, '$balancePaise', 0] } },
        denaPaise: {
          $sum: { $cond: [{ $lt: ['$balancePaise', 0] }, { $abs: '$balancePaise' }, 0] },
        },
      },
    },
  ]);

  return `Kul lena ${rupees(totals?.lenaPaise)} aur dena ${rupees(totals?.denaPaise)}.`;
};

const answerDues = async (owner) => {
  const contacts = await Contact.find({ ownerId: owner._id, balancePaise: { $gt: 0 } })
    .sort({ balancePaise: -1 })
    .limit(5)
    .select('name balancePaise');

  if (!contacts.length) return 'Kisi se lena baaki nahi hai.';

  const lines = contacts.map((contact) => `${contact.name}: ${rupees(contact.balancePaise)}`);
  return `Lena baaki — ${lines.join(', ')}`;
};

const run = async ({ owner, log, text, audioPath }) => {
  const startedAt = Date.now();

  try {
    let transcriptText = text;
    let sttMeta = null;

    if (audioPath) {
      await updateLog(log._id, { status: VOICE_LOG_STATUS.TRANSCRIBING });

      const converted = await pipeline.toWav16kMono(audioPath);
      let stt;
      try {
        stt = await pipeline.transcribe(converted.wavPath);
      } finally {
        await pipeline.download.cleanup(converted.wavPath);
      }

      transcriptText = stt.text || '';
      sttMeta = { ...stt, durationSec: stt.durationSec ?? converted.durationSec };

      await updateLog(log._id, {
        status: VOICE_LOG_STATUS.TRANSCRIBED,
        transcript: {
          text: transcriptText,
          language: stt.language,
          engine: stt.engine,
          avgLogprob: stt.avgLogprob,
        },
        'timings.convert': converted.ms,
        'timings.stt': stt.ms,
      });
    }

    const contacts = await Contact.find({ ownerId: owner._id, isActive: true })
      .select('name aliases phone')
      .lean();

    const result = await pipeline.processText(transcriptText, {
      contacts: contacts.map((contact) => ({
        id: String(contact._id),
        name: contact.name,
        aliases: contact.aliases,
        phone: contact.phone,
      })),
      stt: sttMeta || {},
    });

    if (!result.ok) {
      const reason = result.error || 'AI parsing failed';
      await finish(log, VOICE_LOG_STATUS.FAILED, { errorMessage: reason }, startedAt);
      return { handled: false, reply: REPLY.aiUnavailable, error: reason };
    }

    const { decision, intent, entities } = result;
    const amountPaise = rupeesToPaise(entities.amount);

    const aiSnapshot = {
      intent,
      confidence: decision.confidence,
      name: entities.name ?? null,
      contactName: entities.contactName ?? null,
      amountPaise,
      amountSource: entities.amountSource,
      note: entities.note ?? null,
      reasons: decision.reasons || [],
      missing: decision.missing || [],
    };

    if (MONEY_INTENTS.includes(intent)) {
      const canPost =
        decision.action === 'AUTO_EXECUTE' && Boolean(entities.contactId) && amountPaise > 0;

      if (canPost) {
        const applied = await ledgerService.applyTransaction({
          ownerId: owner._id,
          contactId: entities.contactId,
          type: intent,
          amountPaise,
          note: entities.note ?? '',
          source: 'WHATSAPP',
          by: 'AI',
          externalId: log.waMessageId ? `wa:${log.waMessageId}` : undefined,
        });

        await finish(
          log,
          VOICE_LOG_STATUS.COMPLETED,
          { contactId: entities.contactId, ai: aiSnapshot, entryId: applied.entry.id },
          startedAt,
        );

        return {
          handled: true,
          reply: [
            decision.replyText,
            replies.updatedBalance(entities.contactName || entities.name, applied.balancePaise),
          ].filter(Boolean).join('\n'),
          entryId: applied.entry.id,
          duplicated: applied.duplicated,
        };
      }

      const proposal = await createProposalFrom({ owner, log, result, amountPaise });

      await finish(
        log,
        VOICE_LOG_STATUS.NEEDS_CONFIRMATION,
        {
          contactId: entities.contactId || null,
          ai: aiSnapshot,
          pendingActionId: proposal._id,
        },
        startedAt,
      );

      return {
        handled: true,
        reply: `${decision.replyText} ${REPLY.staged}`,
        pendingActionId: String(proposal._id),
      };
    }

    if (intent === 'QUERY_BALANCE') {
      const reply = await answerBalance(owner, entities);
      await finish(
        log,
        VOICE_LOG_STATUS.COMPLETED,
        { ai: aiSnapshot, contactId: entities.contactId || null },
        startedAt,
      );
      return { handled: true, reply };
    }

    if (intent === 'LIST_DUES') {
      const reply = await answerDues(owner);
      await finish(log, VOICE_LOG_STATUS.COMPLETED, { ai: aiSnapshot }, startedAt);
      return { handled: true, reply };
    }

    // Contact management, undo and reminders are not part of this build.
    await finish(
      log,
      VOICE_LOG_STATUS.FAILED,
      { ai: aiSnapshot, errorMessage: `Intent ${intent} is not handled by this build` },
      startedAt,
    );
    return { handled: false, reply: REPLY.unsupported };
  } catch (error) {
    await finish(log, VOICE_LOG_STATUS.FAILED, { errorMessage: error.message }, startedAt);
    console.error(`  ✖ WhatsApp processing failed: ${error.message}`);
    return { handled: false, reply: replies.processingFailed(), error: error.message };
  }
};

const processTextCommand = async (payload = {}) => {
  if (!pipeline) return { handled: false, reply: replies.aiNotConnected() };

  const owner = await resolveOwner();
  if (!owner) return { handled: false, reply: replies.notConfigured() };

  const log = await createLog({
    ownerId: owner._id,
    waMessageId: payload.waMessageId || null,
    kind: 'text',
    senderNumber: normalizeNumber(payload.from),
    transcript: { text: payload.text || '' },
    status: VOICE_LOG_STATUS.PROCESSING,
    receivedAt: new Date(),
  });

  return run({ owner, log, text: payload.text || '' });
};

const processVoiceNote = async (payload = {}) => {
  if (!pipeline) return { handled: false, reply: replies.aiNotConnected() };

  const owner = await resolveOwner();
  if (!owner) return { handled: false, reply: replies.notConfigured() };

  if (!payload.audioPath || !fs.existsSync(payload.audioPath)) {
    return { handled: false, reply: replies.downloadFailed() };
  }

  const fileName = path.basename(payload.audioPath);
  const log = await createLog({
    ownerId: owner._id,
    waMessageId: payload.waMessageId || null,
    kind: 'voice',
    senderNumber: normalizeNumber(payload.from),
    audio: {
      fileName,
      mimetype: payload.mimetype || null,
      durationSeconds: payload.durationSeconds ?? null,
      sizeBytes: fs.statSync(payload.audioPath).size,
      retained: true,
    },
    status: VOICE_LOG_STATUS.RECEIVED,
    receivedAt: payload.receivedAt ? new Date(payload.receivedAt) : new Date(),
  });

  return run({ owner, log, audioPath: payload.audioPath });
};

/** Registered once at boot with bot.configureProcessors(). */
const createWhatsAppProcessors = () => ({ processTextCommand, processVoiceNote });

module.exports = {
  createWhatsAppProcessors,
  processTextCommand,
  processVoiceNote,
  resolveOwner,
  mapReason,
};
