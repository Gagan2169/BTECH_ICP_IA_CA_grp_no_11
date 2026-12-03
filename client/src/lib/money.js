import { formatINR } from './currency';

/** Integer paise → rupees. Never used for arithmetic on the server's behalf. */
export const paiseToRupees = (paise) =>
  typeof paise === 'number' && Number.isFinite(paise) ? paise / 100 : null;

/**
 * Parses a rupee string from an input into integer paise, without floating
 * point: "1234.5" → 123450, "12.567" → 1256 (two decimals only).
 * Returns null when the value is not a usable positive amount.
 */
export const parseRupeesToPaise = (value) => {
  const cleaned = String(value ?? '').replace(/[^\d.]/g, '');
  if (!cleaned) return null;

  const [wholePart, fractionPart = ''] = cleaned.split('.');
  const whole = Number(wholePart || '0');
  const fraction = Number((fractionPart + '00').slice(0, 2));

  if (!Number.isFinite(whole) || !Number.isFinite(fraction)) return null;

  const total = whole * 100 + fraction;
  return Number.isInteger(total) && total > 0 ? total : null;
};

/** ₹ with Indian digit grouping from paise. */
export const formatPaise = (paise) => formatINR(paiseToRupees(paise));

/**
 * Signed display for a ledger row: the direction carries the sign, the amount
 * stays positive.
 */
export const formatSignedPaise = (paise, direction) => {
  const amount = formatPaise(paise);
  if (!amount) return null;
  return `${direction > 0 ? '+' : '−'} ${amount}`;
};
