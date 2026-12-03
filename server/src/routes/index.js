const { Router } = require('express');
const authRoutes = require('./auth.routes');
const contactRoutes = require('./contact.routes');
const ledgerRoutes = require('./ledger.routes');
const voiceLogRoutes = require('./voiceLog.routes');
const pendingActionRoutes = require('./pendingAction.routes');
const healthRoutes = require('./health.routes');
const voiceInputRoutes = require('./voiceInput.routes');
const chatInputRoutes = require('./chatInput.routes');

const router = Router();

// Everything below is mounted under /api/v1 (see src/app.js).
router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/contacts', contactRoutes);
router.use('/voice-logs', voiceLogRoutes);
router.use('/voice-input', voiceInputRoutes);
router.use('/chat-input', chatInputRoutes);
router.use('/pending-actions', pendingActionRoutes);

// The ledger router owns /dashboard, /contacts/:id/entries and /entries/:id/undo,
// so it is mounted at the root. Contact routes that don't match fall through to it.
router.use('/', ledgerRoutes);

module.exports = router;
