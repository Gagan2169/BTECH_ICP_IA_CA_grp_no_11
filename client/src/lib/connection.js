export const CONNECTION_STATUS = {
  idle: 'idle',
  checking: 'checking',
  connected: 'connected',
  disconnected: 'disconnected',
};

export const CONNECTION_LABELS = {
  idle: 'Not checked',
  checking: 'Checking…',
  connected: 'Backend Connected',
  disconnected: 'Backend Disconnected',
};

const TONES = {
  connected: 'success',
  disconnected: 'error',
  checking: 'pending',
  idle: 'unknown',
};

export const connectionTone = (status) => TONES[status] ?? 'unknown';

const DOT_COLORS = {
  connected: 'bg-ink',
  disconnected: 'bg-scarlet',
  checking: 'bg-ink/30',
  idle: 'bg-ink/20',
};

export const connectionDotColor = (status) => DOT_COLORS[status] ?? DOT_COLORS.idle;
