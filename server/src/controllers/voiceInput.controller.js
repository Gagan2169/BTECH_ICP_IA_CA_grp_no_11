const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { VoiceLog } = require('../models');
const { config } = require('../config/env');
const processing = require('../services/whatsappProcessing.service');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/apiResponse');

const AUDIO_TYPES = {
  'audio/webm': '.webm',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/mp4': '.m4a',
  'audio/mpeg': '.mp3',
  'audio/aac': '.aac',
};
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const processVoiceInput = async (req, res) => {
  const mimetype = String(req.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const extension = AUDIO_TYPES[mimetype];
  if (!extension) {
    throw AppError.validation('Unsupported audio type. Record audio as WebM, Ogg, WAV, MP4 or MP3.');
  }
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    throw AppError.validation('Audio recording is empty.');
  }
  if (req.body.length > MAX_AUDIO_BYTES) {
    throw new AppError('AUDIO_TOO_LARGE', 'Audio recording must be 25 MB or smaller.', 413);
  }

  const idempotencyKey = req.get('idempotency-key');
  if (!idempotencyKey || !UUID_PATTERN.test(idempotencyKey)) {
    throw AppError.validation('A valid Idempotency-Key UUID header is required.');
  }

  await fs.mkdir(config.whatsappMediaPath, { recursive: true });
  const fileName = `dashboard-${randomUUID()}${extension}`;
  const filePath = path.join(config.whatsappMediaPath, fileName);
  await fs.writeFile(filePath, req.body, { flag: 'wx' });

  let result;
  try {
    result = await processing.processDashboardVoiceNote({
      ownerId: req.owner.id,
      audioPath: filePath,
      fileName,
      mimetype,
      sizeBytes: req.body.length,
      idempotencyKey,
    });
  } catch (error) {
    const retainedLog = await VoiceLog.exists({ ownerId: req.owner.id, idempotencyKey });
    if (!retainedLog) {
      try {
        await fs.unlink(filePath);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') {
          console.error(`  ✖ Could not remove unreferenced dashboard audio: ${cleanupError.message}`);
        }
      }
    }
    throw error;
  }

  if (result.duplicated) {
    try {
      await fs.unlink(filePath);
    } catch (cleanupError) {
      if (cleanupError.code !== 'ENOENT') {
        console.error(`  ✖ Could not remove duplicate dashboard audio: ${cleanupError.message}`);
      }
    }
  }

  return sendSuccess(
    res,
    result,
    result.duplicated ? 'This recording was already submitted' : 'Voice recording processed',
    result.processing ? 202 : 200,
  );
};

module.exports = { processVoiceInput, MAX_AUDIO_BYTES, AUDIO_TYPES };
