const { Router } = require('express');
const { databaseHealthCheck, healthCheck, aiHealthCheck } = require('../controllers/health.controller');

const router = Router();

router.get('/', healthCheck);
router.get('/database', databaseHealthCheck);
// ffmpeg + Ollama readiness. No Whisper worker is started by this probe.
router.get('/ai', aiHealthCheck);

module.exports = router;
