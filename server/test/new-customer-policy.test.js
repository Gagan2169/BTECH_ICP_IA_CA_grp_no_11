const assert = require('node:assert/strict');
const test = require('node:test');
const { canAutoCreateCustomer } = require('../src/pipeline/newCustomerPolicy');

const clearNewCustomerCommand = () => ({
  decision: {
    action: 'CONFIRM',
    confidence: 0.9,
    missing: [],
    reasons: ['NEW_CONTACT'],
  },
  entities: {
    isNewContact: true,
    name: 'Ramesh',
    amountSource: 'both',
  },
  amountPaise: 10000,
});

test('allows an explicit new customer only when the name and amount are clear', () => {
  assert.equal(canAutoCreateCustomer(clearNewCustomerCommand()), true);
});

test('requires high confidence, parser/model agreement and no other warnings', () => {
  const command = clearNewCustomerCommand();

  assert.equal(
    canAutoCreateCustomer({ ...command, decision: { ...command.decision, confidence: 0.84 } }),
    false,
  );
  assert.equal(
    canAutoCreateCustomer({
      ...command,
      entities: { ...command.entities, amountSource: 'llm' },
    }),
    false,
  );
  assert.equal(
    canAutoCreateCustomer({
      ...command,
      decision: { ...command.decision, reasons: ['NEW_CONTACT', 'AMOUNT_MISMATCH'] },
    }),
    false,
  );
  assert.equal(
    canAutoCreateCustomer({
      ...command,
      decision: { ...command.decision, missing: ['amount'] },
    }),
    false,
  );
});
