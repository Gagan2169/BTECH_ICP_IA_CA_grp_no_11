const { Router } = require('express');
const { databaseHealthCheck, healthCheck } = require('../controllers/health.controller');

const router = Router();

router.get('/', healthCheck);
router.get('/database', databaseHealthCheck);

module.exports = router;
