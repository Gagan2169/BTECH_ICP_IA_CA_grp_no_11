/**
 * Single import point for models, so future modules (AI, WhatsApp) depend on
 * this file instead of reaching into individual model files.
 */
const Owner = require('./Owner');
const Contact = require('./Contact');
const Entry = require('./Entry');
const VoiceLog = require('./VoiceLog');
const PendingAction = require('./PendingAction');

module.exports = { Owner, Contact, Entry, VoiceLog, PendingAction };
