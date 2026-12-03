/** Shown wherever a figure has no value yet. Never substituted with 0. */
export const UNAVAILABLE = '—';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/**
 * Formats an amount with Indian digit grouping, e.g. 1234567 -> ₹12,34,567.
 * Returns null when there is no amount, so callers can render UNAVAILABLE.
 */
export const formatINR = (amount) => {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return null;
  return inrFormatter.format(Number(amount));
};

export const formatINROrUnavailable = (amount) => formatINR(amount) ?? UNAVAILABLE;
