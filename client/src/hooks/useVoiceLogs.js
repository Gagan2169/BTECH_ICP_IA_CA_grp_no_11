import { listVoiceLogs } from '../lib/voiceLogsApi';
import { useAsyncData } from './useAsyncData';

/** GET /voice-logs for the audit list. `group` is all|successful|failed|pending. */
export const useVoiceLogs = ({ group = 'all', search = '', source = '', page = 1, limit = 25 } = {}) => {
  const key = JSON.stringify({ group, search, source, page, limit });

  return useAsyncData(
    () => listVoiceLogs({ group: group === 'all' ? '' : group, search, source, page, limit }),
    key,
    { refreshMs: 5000 },
  );
};

export default useVoiceLogs;
