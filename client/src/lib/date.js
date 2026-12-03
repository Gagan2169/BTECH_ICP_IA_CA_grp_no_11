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

/** "14:32:07" — for the latest health-check timestamp. */
export const formatTime = (date) => (date ? timeFormatter.format(date) : null);

/** "03 Dec 2026, 14:32" */
export const formatDateTime = (date) => (date ? dateTimeFormatter.format(date) : null);

/** "320 ms" / "1.4 s" */
export const formatDuration = (ms) => {
  if (ms === null || ms === undefined) return null;
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
};
