const fs = require('node:fs');
const path = require('node:path');
const mongoose = require('mongoose');
const { VoiceLog } = require('../models');
const { config } = require('../config/env');
const AppError = require('../utils/AppError');

/**
 * Read model for the Voice Logs page. Every function is owner-scoped by the
 * caller's id; nothing here mutates money.
 */

const GROUPS = {
  successful: ['COMPLETED'],
  failed: ['FAILED'],
  pending: ['RECEIVED', 'TRANSCRIBING', 'TRANSCRIBED', 'PROCESSING', 'NEEDS_CONFIRMATION'],
};

const toObjectId = (value, field) => {
  if (!mongoose.Types.ObjectId.isValid(String(value))) throw AppError.invalidId(field);
  return new mongoose.Types.ObjectId(String(value));
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const isPopulated = (contact) => contact && typeof contact === 'object' && contact.name !== undefined;

/** The public shape. No filesystem path is included anywhere. */
const serialize = (log) => ({
  id: String(log._id),
  kind: log.kind,
  source: log.source ?? 'WHATSAPP',
  status: log.status,
  senderNumber: log.senderNumber,
  waMessageId: log.waMessageId,
  contactId: isPopulated(log.contactId) ? String(log.contactId._id) : log.contactId ? String(log.contactId) : null,
  contactName: isPopulated(log.contactId) ? log.contactId.name : null,
  contactPhone: isPopulated(log.contactId) ? log.contactId.phone ?? null : null,
  audio: {
    fileName: log.audio?.fileName ?? null,
    mimetype: log.audio?.mimetype ?? null,
    durationSeconds: log.audio?.durationSeconds ?? null,
    sizeBytes: log.audio?.sizeBytes ?? null,
    // Retained is a claim about storage, not about the file still existing;
    // the audio endpoint answers 404 honestly if the file is gone.
    available: Boolean(log.audio?.retained),
  },
  transcript: {
    text: log.transcript?.text ?? '',
    language: log.transcript?.language ?? null,
    engine: log.transcript?.engine ?? null,
    avgLogprob: log.transcript?.avgLogprob ?? null,
  },
  ai: {
    intent: log.ai?.intent ?? null,
    confidence: log.ai?.confidence ?? null,
    name: log.ai?.name ?? null,
    contactName: log.ai?.contactName ?? null,
    contactCreated: log.ai?.contactCreated ?? false,
    amountPaise: log.ai?.amountPaise ?? null,
    amountSource: log.ai?.amountSource ?? null,
    note: log.ai?.note ?? null,
    reasons: log.ai?.reasons ?? [],
    missing: log.ai?.missing ?? [],
  },
  errorMessage: log.errorMessage,
  entryId: log.entryId ? String(log.entryId) : null,
  pendingActionId: log.pendingActionId ? String(log.pendingActionId) : null,
  receivedAt: log.receivedAt,
  processedAt: log.processedAt,
  durationMs: log.durationMs,
  timings: {
    convert: log.timings?.convert ?? null,
    stt: log.timings?.stt ?? null,
    llm: log.timings?.llm ?? null,
    total: log.timings?.total ?? null,
  },
});

const buildFilter = ({ ownerId, group, status, search, source }) => {
  const filter = { ownerId: toObjectId(ownerId, 'ownerId') };

  if (source === 'WHATSAPP' || source === 'DASHBOARD') {
    filter.source = source;
  }

  if (status) {
    filter.status = String(status);
  } else if (group && GROUPS[group]) {
    filter.status = { $in: GROUPS[group] };
  }

  if (search) {
    const pattern = new RegExp(escapeRegex(String(search).trim()), 'i');
    filter.$or = [
      { senderNumber: pattern },
      { 'transcript.text': pattern },
      { 'ai.name': pattern },
      { 'ai.contactName': pattern },
    ];
  }

  return filter;
};

const list = async ({ ownerId, group, status, search, source, page = 1, limit = 25 }) => {
  const filter = buildFilter({ ownerId, group, status, search, source });
  const safeLimit = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const currentPage = Math.max(1, Math.floor(Number(page) || 1));
  const owner = toObjectId(ownerId, 'ownerId');

  const [logs, total, [aggregatedCounts]] = await Promise.all([
    VoiceLog.find(filter)
      .sort({ receivedAt: -1, createdAt: -1 })
      .skip((currentPage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('contactId', 'name phone'),
    VoiceLog.countDocuments(filter),
    VoiceLog.aggregate([
      { $match: { ownerId: owner } },
      {
        $facet: {
          statusRows: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          messageRows: [
            { $match: { source: 'WHATSAPP' } },
            { $group: { _id: '$kind', count: { $sum: 1 } } },
          ],
        },
      },
    ]),
  ]);

  const statusRows = aggregatedCounts?.statusRows ?? [];
  const messageRows = aggregatedCounts?.messageRows ?? [];
  const counts = { all: 0, successful: 0, failed: 0, pending: 0 };
  statusRows.forEach((row) => {
    counts.all += row.count;
    if (GROUPS.successful.includes(row._id)) counts.successful += row.count;
    else if (GROUPS.failed.includes(row._id)) counts.failed += row.count;
    else if (GROUPS.pending.includes(row._id)) counts.pending += row.count;
  });

  const messageCounts = { total: 0, text: 0, voice: 0 };
  messageRows.forEach((row) => {
    if (row._id !== 'text' && row._id !== 'voice') return;
    messageCounts[row._id] = row.count;
    messageCounts.total += row.count;
  });

  return {
    logs: logs.map((log) => serialize(log.toObject())),
    count: logs.length,
    total,
    page: currentPage,
    limit: safeLimit,
    hasMore: currentPage * safeLimit < total,
    counts,
    messageCounts,
  };
};

const getById = async (ownerId, logId) => {
  const log = await VoiceLog.findOne({
    _id: toObjectId(logId, 'voiceLogId'),
    ownerId: toObjectId(ownerId, 'ownerId'),
  }).populate('contactId', 'name phone');

  if (!log) throw AppError.notFound('VOICE_LOG_NOT_FOUND', 'Voice log not found for this owner');

  return serialize(log.toObject());
};

/**
 * Resolves the retained audio for one log. The file name is reduced to its base
 * name so a stored value can never traverse out of the media directory.
 */
const resolveAudio = async (ownerId, logId) => {
  const log = await VoiceLog.findOne({
    _id: toObjectId(logId, 'voiceLogId'),
    ownerId: toObjectId(ownerId, 'ownerId'),
  });

  if (!log) throw AppError.notFound('VOICE_LOG_NOT_FOUND', 'Voice log not found for this owner');

  if (!log.audio?.fileName || !log.audio?.retained) {
    throw AppError.notFound(
      'AUDIO_NOT_RETAINED',
      'The audio for this message was not kept on the server.',
    );
  }

  const filePath = path.join(config.whatsappMediaPath, path.basename(log.audio.fileName));
  if (!fs.existsSync(filePath)) {
    throw AppError.notFound('AUDIO_NOT_FOUND', 'The stored audio file is no longer on the server.');
  }

  return {
    filePath,
    fileName: path.basename(log.audio.fileName),
    mimetype: log.audio.mimetype || 'audio/ogg',
    sizeBytes: fs.statSync(filePath).size,
  };
};

module.exports = { list, getById, resolveAudio, serialize, GROUPS };
