'use strict';

const canAutoCreateCustomer = ({ decision, entities, amountPaise, threshold = 0.85 } = {}) =>
  decision?.action === 'CONFIRM' &&
  Number.isFinite(decision.confidence) &&
  decision.confidence >= threshold &&
  Array.isArray(decision.missing) &&
  decision.missing.length === 0 &&
  Array.isArray(decision.reasons) &&
  decision.reasons.length === 1 &&
  decision.reasons[0] === 'NEW_CONTACT' &&
  entities?.isNewContact === true &&
  typeof entities.name === 'string' &&
  Boolean(entities.name.trim()) &&
  entities.amountSource === 'both' &&
  Number.isInteger(amountPaise) &&
  amountPaise > 0;

module.exports = { canAutoCreateCustomer };
