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

const indiaDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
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

/** YYYY-MM-DD in the shop's timezone, used by date inputs and "today" links. */
export const toIndiaDateInputValue = (value = new Date()) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = Object.fromEntries(indiaDateFormatter.formatToParts(date).map(({ type, value: part }) => [type, part]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};

/** Date-only ledger filters use inclusive India-day boundaries. */
export const indiaDateBoundary = (value, edge) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return '';
  const time = edge === 'end' ? '23:59:59.999' : '00:00:00.000';
  return `${value}T${time}+05:30`;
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
