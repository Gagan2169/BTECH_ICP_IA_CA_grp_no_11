const assert = require('node:assert/strict');
const test = require('node:test');
const replies = require('../src/bot/replies');

test('updated balance reports amounts owed by a customer', () => {
  assert.equal(replies.updatedBalance('Ramesh', 12500), 'Naya balance: Ramesh se ₹125 lena hai.');
});

test('updated balance reports amounts owed to a customer', () => {
  assert.equal(replies.updatedBalance('Ramesh', -12500), 'Naya balance: Ramesh ko ₹125 dena hai.');
});

test('updated balance reports a settled account', () => {
  assert.equal(replies.updatedBalance('Ramesh', 0), 'Naya balance: Ramesh ka hisaab barabar hai (₹0).');
});
