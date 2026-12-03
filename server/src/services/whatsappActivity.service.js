const { PendingAction, VoiceLog } = require('../models');

/**
 * Operational facts about the WhatsApp channel, read from what was actually
 * stored: the newest incoming message, the newest successful processing and the
 * open proposal count. No invented "last sync" values.
 */
const getActivity = async (ownerId) => {
  let whatsapp = null;
  try {
    whatsapp = require('../bot/wa.client');
  } catch {
    whatsapp = null;
  }

  const [lastMessage, lastProcessed, pendingCount, failedCount, totalCount] = await Promise.all([
    VoiceLog.findOne({ ownerId }).sort({ receivedAt: -1 }).select('kind senderNumber receivedAt status').lean(),
    VoiceLog.findOne({ ownerId, status: 'COMPLETED' })
      .sort({ processedAt: -1 })
      .select('processedAt kind senderNumber')
      .lean(),
    PendingAction.countDocuments({ ownerId, status: 'PENDING' }),
    VoiceLog.countDocuments({ ownerId, status: 'FAILED' }),
    VoiceLog.countDocuments({ ownerId }),
  ]);

  const status = whatsapp
    ? whatsapp.getWhatsAppStatus()
    : {
        status: 'unavailable',
        connected: false,
        linkedNumber: null,
        ownerConfigured: false,
        linkedName: null,
        incomingEventCount: 0,
        ignoredMessageCount: 0,
        lastIgnoredMessage: null,
        lastError: 'WhatsApp module is not available',
      };

  return {
    connection: {
      status: status.status,
      connected: Boolean(status.connected),
      linkedNumber: status.linkedNumber ?? null,
      ownerConfigured: Boolean(status.ownerConfigured),
      selfChatEnabled: Boolean(status.selfChatEnabled),
      linkedName: status.linkedName ?? null,
      incomingEventCount: status.incomingEventCount ?? 0,
      ignoredMessageCount: status.ignoredMessageCount ?? 0,
      lastIgnoredMessage: status.lastIgnoredMessage ?? null,
      connectedAt: status.connectedAt ?? null,
      lastError: status.lastError ?? null,
    },
    lastMessage: lastMessage
      ? {
          kind: lastMessage.kind,
          senderNumber: lastMessage.senderNumber ?? null,
          receivedAt: lastMessage.receivedAt,
          status: lastMessage.status,
        }
      : null,
    lastProcessing: {
      lastSuccessAt: lastProcessed ? lastProcessed.processedAt : null,
      failedCount,
      totalCount,
    },
    pendingCount,
  };
};

module.exports = { getActivity };
