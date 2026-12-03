const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

const shortDateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

/**
 * Intl formatters reject strings, and the API sends ISO strings. Everything is
 * normalised here, and an unusable value returns null instead of throwing —
 * a bad timestamp must never blank a page.
 */
const toDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "14:32:07" — for the latest health-check timestamp. */
export const formatTime = (value) => {
  const date = toDate(value);
  return date ? timeFormatter.format(date) : null;
};

/** "03 Dec 2026, 14:32" */
export const formatDateTime = (value) => {
  const date = toDate(value);
  return date ? dateTimeFormatter.format(date) : null;
};

/** "03 Dec, 14:32" — for dense table rows. */
export const formatShortDate = (value) => {
  const date = toDate(value);
  return date ? shortDateFormatter.format(date) : null;
};

/** "320 ms" / "1.4 s" */
export const formatDuration = (ms) => {
  if (ms === null || ms === undefined) return null;
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
};

const pad = (value) => String(value).padStart(2, '0');

/** Date → the "YYYY-MM-DDTHH:mm" shape a datetime-local input expects. */
export const toDateTimeInputValue = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

/** datetime-local value → ISO string for the API (undefined when empty). */
export const fromDateTimeInputValue = (value) => {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
};
