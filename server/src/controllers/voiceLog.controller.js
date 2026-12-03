const fs = require('node:fs');
const voiceLogService = require('../services/voiceLog.service');
const { sendSuccess } = require('../utils/apiResponse');

/** GET /api/v1/voice-logs */
const listLogs = async (req, res) => {
  const result = await voiceLogService.list({
    ownerId: req.owner.id,
    group: req.query.group,
    status: req.query.status,
    search: req.query.search,
    page: req.query.page,
    limit: req.query.limit,
  });

  return sendSuccess(res, result, 'Success');
};

/** GET /api/v1/voice-logs/:id */
const getLog = async (req, res) => {
  const log = await voiceLogService.getById(req.owner.id, req.params.id);
  return sendSuccess(res, { log }, 'Success');
};

/**
 * GET /api/v1/voice-logs/:id/audio
 * Streams the retained voice note. Ownership is checked before any bytes are
 * read, and the filename never leaves the media directory.
 */
const streamAudio = async (req, res) => {
  const audio = await voiceLogService.resolveAudio(req.owner.id, req.params.id);
  const safeName = audio.fileName.replace(/["\\\r\n]/g, '_');

  res.set('Content-Type', audio.mimetype);
  res.set('Content-Length', String(audio.sizeBytes));
  res.set('Content-Disposition', `inline; filename="${safeName}"`);
  res.set('Cache-Control', 'private, no-store');

  const stream = fs.createReadStream(audio.filePath);
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  stream.pipe(res);
};

module.exports = { listLogs, getLog, streamAudio };
