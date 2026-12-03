const assert = require('node:assert/strict');
const test = require('node:test');
const { createMessageFilter, REASONS } = require('../src/bot/filters');
const { createMessageHandler } = require('../src/bot/messageHandler');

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
  const handler = createMessageHandler({
    sendMessage: async (to) => { repliedTo = to; },
    processTextCommand: async () => ({ reply: 'Command received.' }),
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
  });

  assert.equal(result.outcome, 'text_processed');
  assert.equal(repliedTo, `${OWNER_NUMBER}@c.us`);
});
