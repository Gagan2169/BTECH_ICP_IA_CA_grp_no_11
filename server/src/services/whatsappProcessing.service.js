const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { Contact, Owner, VoiceLog } = require('../models');
const { VOICE_LOG_STATUS } = require('../models/VoiceLog');
const { PENDING_REASONS } = require('../models/PendingAction');
const { config } = require('../config/env');
const { canAutoCreateCustomer } = require('../pipeline/newCustomerPolicy');
const { normalizeNumber } = require('../bot/filters');
const replies = require('../bot/replies');
const ledgerService = require('./ledger.service');
const pendingActionService = require('./pendingAction.service');
const voiceLogService = require('./voiceLog.service');
const AppError = require('../utils/AppError');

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
const ACTIVE_STATUSES = [
  VOICE_LOG_STATUS.RECEIVED,
  VOICE_LOG_STATUS.TRANSCRIBING,
  VOICE_LOG_STATUS.TRANSCRIBED,
  VOICE_LOG_STATUS.PROCESSING,
];

const REPLY = {
  aiUnavailable:
    'Message mila, lekin AI parser jawab nahi de raha. Kuch record nahi hua. Server par Ollama aur ffmpeg check karein.',
  unsupported: 'Yeh command is build me support nahi ki gayi. Kuch record nahi hua.',
  staged: 'Dashboard → Pending Actions me confirm karein.',
};

const rupees = (paise) => `₹${(Number(paise || 0) / 100).toLocaleString('en-IN')}`;
const rupeesToPaise = (amount) =>
  amount === null || amount === undefined ? null : Math.round(Number(amount) * 100);
const configuredAutoThreshold = Number.parseFloat(process.env.DECIDE_AUTO_THRESHOLD || '0.85');
const AUTO_CREATE_CONTACT_THRESHOLD = Number.isFinite(configuredAutoThreshold)
  ? configuredAutoThreshold
  : 0.85;
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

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
    waMessageId: log.waMessageId || (log.idempotencyKey ? `dashboard:${log.idempotencyKey}` : null),
    senderNumber: log.source === 'DASHBOARD' ? null : log.senderNumber || null,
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

    // Keep the model and total timings for the review screen.
    if (result.debug?.timings) {
      await updateLog(log._id, {
        'timings.llm': result.debug.timings.llm ?? null,
        'timings.total': Date.now() - startedAt,
      });
    }

    if (!result.ok) {
      const reason = result.error || 'AI parsing failed';
      await finish(
        log,
        VOICE_LOG_STATUS.FAILED,
        { errorMessage: reason, replyText: REPLY.aiUnavailable },
        startedAt,
      );
      return { handled: false, reply: REPLY.aiUnavailable, error: reason };
    }

    const { decision, intent, entities } = result;
    const amountPaise = rupeesToPaise(entities.amount);
    let contactCreated = false;

    const canCreateNamedContact =
      MONEY_INTENTS.includes(intent) &&
      canAutoCreateCustomer({
        decision,
        entities,
        amountPaise,
        threshold: AUTO_CREATE_CONTACT_THRESHOLD,
      });

    if (canCreateNamedContact) {
      const name = entities.name.trim();
      const existingContact = await Contact.findOne({
        ownerId: owner._id,
        isActive: true,
        name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
      });
      const contact = existingContact || await Contact.create({ ownerId: owner._id, name });
      entities.contactId = String(contact._id);
      entities.contactName = contact.name;
      contactCreated = !existingContact;
      decision.action = 'AUTO_EXECUTE';
      decision.requiresConfirmation = false;
      decision.replyText = `${contact.name} ka naya khata bana diya hai.`;
    }

    const aiSnapshot = {
      intent,
      confidence: decision.confidence,
      name: entities.name ?? null,
      contactName: entities.contactName ?? null,
      contactCreated,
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
          source: log.source === 'DASHBOARD' ? 'DASHBOARD' : 'WHATSAPP',
          by: 'AI',
          externalId: log.waMessageId
            ? `wa:${log.waMessageId}`
            : log.idempotencyKey
              ? `dashboard:${log.idempotencyKey}`
              : undefined,
        });

        const reply = [
          decision.replyText,
          replies.updatedBalance(entities.contactName || entities.name, applied.balancePaise),
        ].filter(Boolean).join('\n');

        await finish(
          log,
          VOICE_LOG_STATUS.COMPLETED,
          {
            contactId: entities.contactId,
            ai: aiSnapshot,
            entryId: applied.entry.id,
            replyText: reply,
          },
          startedAt,
        );

        return {
          handled: true,
          reply,
          entryId: applied.entry.id,
          duplicated: applied.duplicated,
        };
      }

      const proposal = await createProposalFrom({ owner, log, result, amountPaise });
      const reply = contactCreated
        ? `${entities.contactName} ko naya customer bana diya hai. Entry ko Pending Actions mein confirm karein; phone number baad mein Contacts mein add karein.`
        : `${decision.replyText} ${REPLY.staged}`;

      await finish(
        log,
        VOICE_LOG_STATUS.NEEDS_CONFIRMATION,
        {
          contactId: entities.contactId || null,
          ai: aiSnapshot,
          pendingActionId: proposal._id,
          replyText: reply,
        },
        startedAt,
      );

      return {
        handled: true,
        reply,
        pendingActionId: String(proposal._id),
        contactId: entities.contactId || null,
        contactCreated,
      };
    }

    if (intent === 'QUERY_BALANCE') {
      const reply = await answerBalance(owner, entities);
      await finish(
        log,
        VOICE_LOG_STATUS.COMPLETED,
        { ai: aiSnapshot, contactId: entities.contactId || null, replyText: reply },
        startedAt,
      );
      return { handled: true, reply };
    }

    if (intent === 'LIST_DUES') {
      const reply = await answerDues(owner);
      await finish(log, VOICE_LOG_STATUS.COMPLETED, { ai: aiSnapshot, replyText: reply }, startedAt);
      return { handled: true, reply };
    }

    // Contact management, undo and reminders are not part of this build.
    const reply = REPLY.unsupported;
    await finish(
      log,
      VOICE_LOG_STATUS.FAILED,
      {
        ai: aiSnapshot,
        errorMessage: `Intent ${intent} is not handled by this build`,
        replyText: reply,
      },
      startedAt,
    );
    return { handled: false, reply };
  } catch (error) {
    const reply = replies.processingFailed();
    await finish(
      log,
      VOICE_LOG_STATUS.FAILED,
      { errorMessage: error.message, replyText: reply },
      startedAt,
    );
    console.error(`  ✖ WhatsApp processing failed: ${error.message}`);
    return { handled: false, reply, error: error.message };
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
    senderNumber: normalizeNumber(payload.senderNumber || payload.from),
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
    senderNumber: normalizeNumber(payload.senderNumber || payload.from),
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

const processDashboardVoiceNote = async ({
  ownerId,
  audioPath,
  fileName,
  mimetype,
  sizeBytes,
  idempotencyKey,
} = {}) => {
  const owner = await Owner.findById(ownerId).select('_id name').lean();
  if (!owner) {
    throw AppError.notFound('OWNER_NOT_FOUND', 'Authenticated owner account was not found');
  }

  const existing = await VoiceLog.findOne({ ownerId: owner._id, idempotencyKey });
  if (existing) {
    const processing = [
      VOICE_LOG_STATUS.RECEIVED,
      VOICE_LOG_STATUS.TRANSCRIBING,
      VOICE_LOG_STATUS.TRANSCRIBED,
      VOICE_LOG_STATUS.PROCESSING,
    ].includes(existing.status);
    return {
      logId: String(existing._id),
      status: existing.status,
      transcript: existing.transcript?.text ?? '',
      reply: existing.replyText || (processing
        ? 'This recording is already being processed.'
        : existing.errorMessage || 'This recording was already processed.'),
      pendingActionId: existing.pendingActionId ? String(existing.pendingActionId) : null,
      contactId: existing.contactId ? String(existing.contactId) : null,
      contactCreated: Boolean(existing.ai?.contactCreated),
      error: existing.errorMessage || null,
      processing,
      duplicated: true,
    };
  }

  let log;
  try {
    log = await VoiceLog.create({
      ownerId: owner._id,
      source: 'DASHBOARD',
      idempotencyKey,
      kind: 'voice',
      senderNumber: 'Dashboard microphone',
      audio: {
        fileName,
        mimetype,
        sizeBytes,
        retained: true,
      },
      status: VOICE_LOG_STATUS.RECEIVED,
      receivedAt: new Date(),
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const duplicate = await VoiceLog.findOne({ ownerId: owner._id, idempotencyKey });
    if (!duplicate) throw error;
    const processing = [
      VOICE_LOG_STATUS.RECEIVED,
      VOICE_LOG_STATUS.TRANSCRIBING,
      VOICE_LOG_STATUS.TRANSCRIBED,
      VOICE_LOG_STATUS.PROCESSING,
    ].includes(duplicate.status);
    return {
      logId: String(duplicate._id),
      status: duplicate.status,
      transcript: duplicate.transcript?.text ?? '',
      reply: duplicate.replyText || (processing
        ? 'This recording is already being processed.'
        : duplicate.errorMessage || 'This recording was already processed.'),
      pendingActionId: duplicate.pendingActionId ? String(duplicate.pendingActionId) : null,
      contactId: duplicate.contactId ? String(duplicate.contactId) : null,
      contactCreated: Boolean(duplicate.ai?.contactCreated),
      error: duplicate.errorMessage || null,
      processing,
      duplicated: true,
    };
  }

  const result = await run({ owner, log, audioPath });
  const completedLog = await VoiceLog.findById(log._id).lean();
  const reply = completedLog?.replyText || result.reply || completedLog?.errorMessage || 'Voice processing finished.';

  return {
    logId: String(log._id),
    status: completedLog?.status ?? VOICE_LOG_STATUS.FAILED,
    transcript: completedLog?.transcript?.text ?? '',
    reply,
    pendingActionId: completedLog?.pendingActionId ? String(completedLog.pendingActionId) : null,
    contactId: completedLog?.contactId ? String(completedLog.contactId) : result.contactId ?? null,
    contactCreated: Boolean(completedLog?.ai?.contactCreated),
    error: completedLog?.errorMessage || null,
    processing: false,
    duplicated: false,
  };
};

const processDashboardTextCommand = async ({ ownerId, text, idempotencyKey } = {}) => {
  const owner = await Owner.findById(ownerId).select('_id name').lean();
  if (!owner) {
    throw AppError.notFound('OWNER_NOT_FOUND', 'Authenticated owner account was not found');
  }

  const toResult = (log, fallback, duplicated) => {
    if (!log) throw new Error('Dashboard chat log was not found after processing');
    const processing = ACTIVE_STATUSES.includes(log.status);
    return {
      logId: String(log._id),
      status: log.status,
      transcript: log.transcript?.text ?? '',
      reply: log.replyText || (processing
        ? 'This command is already being processed.'
        : log.errorMessage || fallback || 'This command was already processed.'),
      pendingActionId: log.pendingActionId ? String(log.pendingActionId) : null,
      contactId: log.contactId ? String(log.contactId) : null,
      contactCreated: Boolean(log.ai?.contactCreated),
      entryId: log.entryId ? String(log.entryId) : null,
      error: log.errorMessage || null,
      processing,
      duplicated,
    };
  };

  const existing = await VoiceLog.findOne({ ownerId: owner._id, idempotencyKey }).lean();
  if (existing) return toResult(existing, null, true);

  let log;
  try {
    log = await VoiceLog.create({
      ownerId: owner._id,
      source: 'DASHBOARD',
      idempotencyKey,
      kind: 'text',
      senderNumber: 'Dashboard chat',
      transcript: { text },
      status: VOICE_LOG_STATUS.RECEIVED,
      receivedAt: new Date(),
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const duplicate = await VoiceLog.findOne({ ownerId: owner._id, idempotencyKey }).lean();
    if (!duplicate) throw error;
    return toResult(duplicate, null, true);
  }

  await updateLog(log._id, { status: VOICE_LOG_STATUS.PROCESSING });
  const result = await run({ owner, log, text });
  const completedLog = await VoiceLog.findById(log._id).lean();

  return toResult(completedLog, result.reply, false);
};

/**
 * Runs an already-received voice note through the pipeline again. The audio is
 * read from the retained media directory, so this works after fixing a broken
 * local tool (ffmpeg, Whisper, Ollama) without asking the shopkeeper to re-send.
 *
 * Money safety: the ledger call keeps the same externalId, so a note that did
 * post earlier can never post a second entry.
 */
const reprocessVoiceLog = async ({ ownerId, logId }) => {
  if (!pipeline) {
    throw AppError.conflict('AI_UNAVAILABLE', 'The AI pipeline is not available on this server');
  }

  const log = await VoiceLog.findOne({ _id: logId, ownerId });
  if (!log) {
    throw AppError.notFound('VOICE_LOG_NOT_FOUND', 'Voice log not found for this owner');
  }
  if (log.kind !== 'voice') {
    throw AppError.conflict('NOT_A_VOICE_NOTE', 'Only voice notes can be processed again');
  }
  if (ACTIVE_STATUSES.includes(log.status)) {
    throw AppError.conflict('ALREADY_PROCESSING', 'This recording is already being processed');
  }

  const owner = await Owner.findById(ownerId).select('_id name').lean();
  if (!owner) {
    throw AppError.notFound('OWNER_NOT_FOUND', 'Authenticated owner account was not found');
  }

  // Throws when the audio was not retained or the file is gone.
  const audio = await voiceLogService.resolveAudio(ownerId, logId);

  await VoiceLog.updateOne(
    { _id: log._id, ownerId },
    {
      $set: {
        status: VOICE_LOG_STATUS.RECEIVED,
        errorMessage: null,
        replyText: null,
        processedAt: null,
        durationMs: null,
        'timings.convert': null,
        'timings.stt': null,
        'timings.llm': null,
        'timings.total': null,
      },
    },
  );

  log.status = VOICE_LOG_STATUS.RECEIVED;
  log.errorMessage = null;

  const result = await run({ owner, log, audioPath: audio.filePath });
  const fresh = await VoiceLog.findById(log._id).lean();

  return {
    logId: String(log._id),
    status: fresh?.status ?? VOICE_LOG_STATUS.FAILED,
    reply: fresh?.replyText || result.reply || fresh?.errorMessage || null,
    error: fresh?.errorMessage ?? null,
    pendingActionId: fresh?.pendingActionId ? String(fresh.pendingActionId) : null,
    entryId: fresh?.entryId ? String(fresh.entryId) : null,
  };
};

/** Registered once at boot with bot.configureProcessors(). */
const createWhatsAppProcessors = () => ({ processTextCommand, processVoiceNote });

module.exports = {
  createWhatsAppProcessors,
  processTextCommand,
  processVoiceNote,
  processDashboardVoiceNote,
  processDashboardTextCommand,
  reprocessVoiceLog,
  resolveOwner,
  mapReason,
};
