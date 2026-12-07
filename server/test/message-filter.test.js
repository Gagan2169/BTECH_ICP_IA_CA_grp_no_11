const assert = require('node:assert/strict');
const test = require('node:test');
const { createMessageFilter, REASONS } = require('../src/bot/filters');
const { createMessageHandler } = require('../src/bot/messageHandler');
const { resolvePhoneNumber, isSelfChatMessage } = require('../src/bot/messageIdentity');

const OWNER_NUMBER = '919876543210';

const makeMessage = (overrides = {}) => ({
  from: `${OWNER_NUMBER}@c.us`,
  to: `${OWNER_NUMBER}@c.us`,
  fromMe: true,
  type: 'ptt',
  id: { _serialized: 'message-self-1' },
  ...overrides,
});

test('ignores outgoing messages unless explicitly verified as owner self-chat', () => {
  const filter = createMessageFilter({ ownerNumber: OWNER_NUMBER });

  assert.equal(filter.evaluate(makeMessage()).reason, REASONS.FROM_SELF);

  const accepted = filter.evaluate(makeMessage(), { ownerSelfChat: true });
  assert.equal(accepted.accepted, true);
  assert.equal(accepted.kind, 'voice');
});

test('accepts incoming text from the configured owner phone', () => {
  const filter = createMessageFilter({ ownerNumber: OWNER_NUMBER });
  const message = makeMessage({
    fromMe: false,
    from: `${OWNER_NUMBER}@c.us`,
    to: '919999999999@c.us',
    type: 'chat',
    body: 'Ramesh ka balance batao',
    id: { _serialized: 'message-incoming-text-1' },
  });

  const result = filter.evaluate(message);
  assert.equal(result.accepted, true);
  assert.equal(result.kind, 'text');
});

test('authorizes a LID chat using its resolved phone number', async () => {
  const filter = createMessageFilter({ ownerNumber: OWNER_NUMBER });
  const lid = '123456789012345@lid';
  const client = {
    getContactLidAndPhone: async (ids) => {
      assert.deepEqual(ids, [lid]);
      return [{ lid, pn: `${OWNER_NUMBER}@c.us` }];
    },
  };
  const senderNumber = await resolvePhoneNumber(client, lid);
  const result = filter.evaluate(
    makeMessage({
      fromMe: false,
      from: lid,
      to: '919999999999@c.us',
      type: 'chat',
      body: 'Sita gave 10000 rupees',
      id: { _serialized: 'message-lid-text-1' },
    }),
    { verifiedSenderNumber: senderNumber },
  );

  assert.equal(senderNumber, OWNER_NUMBER);
  assert.equal(result.accepted, true);
  assert.equal(result.kind, 'text');
});

test('does not authorize an unresolved LID as a phone number', async () => {
  const filter = createMessageFilter({ ownerNumber: OWNER_NUMBER });
  const lid = '123456789012345@lid';
  const senderNumber = await resolvePhoneNumber(
    { getContactLidAndPhone: async () => [{ lid, pn: null }] },
    lid,
  );
  const result = filter.evaluate(makeMessage({ fromMe: false, from: lid }), {
    verifiedSenderNumber: senderNumber,
  });

  assert.equal(senderNumber, null);
  assert.equal(result.accepted, false);
  assert.equal(result.reason, REASONS.SENDER_ID_UNRESOLVED);
});

test('recognizes the linked account own-chat even when WhatsApp uses a LID', async () => {
  const message = {
    fromMe: true,
    to: '123456789012345@lid',
    getChat: async () => ({
      getContact: async () => ({ isMe: true }),
    }),
  };

  assert.equal(await isSelfChatMessage(message), true);
});

test('self-chat authorization still rejects messages sent to a different number', () => {
  const filter = createMessageFilter({ ownerNumber: OWNER_NUMBER });
  const message = makeMessage({
    to: '919999999999@c.us',
    id: { _serialized: 'message-other-1' },
  });

  const result = filter.evaluate(message, { ownerSelfChat: true });
  assert.equal(result.accepted, false);
  assert.equal(result.reason, REASONS.UNAUTHORIZED_SENDER);
});

test('replies to owner commands in the same linked account chat', async () => {
  let repliedTo;
  let processedSender;
  const handler = createMessageHandler({
    sendMessage: async (to) => { repliedTo = to; },
    processTextCommand: async (payload) => {
      processedSender = payload.senderNumber;
      return { reply: 'Command received.' };
    },
    mediaDirectory: 'unused',
  });
  const message = makeMessage({
    type: 'chat',
    body: 'Ramesh ka balance batao',
    id: { _serialized: 'message-self-text-1' },
  });

  const result = await handler.handle({
    message,
    kind: 'text',
    messageId: 'message-self-text-1',
    senderNumber: OWNER_NUMBER,
  });

  assert.equal(result.outcome, 'text_processed');
  assert.equal(repliedTo, `${OWNER_NUMBER}@c.us`);
  assert.equal(processedSender, OWNER_NUMBER);
});
