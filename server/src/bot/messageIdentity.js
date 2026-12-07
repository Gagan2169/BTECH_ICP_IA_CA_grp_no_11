const { normalizeNumber } = require('./filters');

const resolvePhoneNumber = async (waClient, chatId) => {
  const serializedId = String(chatId || '');
  const server = serializedId.split('@')[1];

  if (server !== 'lid') return normalizeNumber(serializedId);
  if (typeof waClient?.getContactLidAndPhone !== 'function') return null;

  const [identity] = await waClient.getContactLidAndPhone([serializedId]);
  const phoneNumber = normalizeNumber(identity?.pn || '');
  return phoneNumber || null;
};

const isSelfChatMessage = async (message) => {
  const chatId = String(message?.fromMe ? message.to || '' : message?.from || '');
  if (!chatId || chatId.endsWith('@g.us') || chatId === 'status@broadcast') return false;

  const chat = await message.getChat();
  const contact = await chat?.getContact();
  return contact?.isMe === true;
};

module.exports = { resolvePhoneNumber, isSelfChatMessage };
