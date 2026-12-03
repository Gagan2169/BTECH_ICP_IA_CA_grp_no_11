const { Router } = require('express');
const { listLogs, getLog, streamAudio, reprocessLog } = require('../controllers/voiceLog.controller');
const { requireAuth } = require('../middleware/auth.middleware');

const router = Router();

// Every log belongs to the authenticated owner; nothing here is public.
router.use(requireAuth);

router.get('/', listLogs);
router.get('/:id', getLog);
router.get('/:id/audio', streamAudio);
router.post('/:id/reprocess', reprocessLog);

module.exports = router;
