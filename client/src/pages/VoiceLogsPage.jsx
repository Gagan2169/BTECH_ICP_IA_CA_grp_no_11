import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { LedgerTable } from '../components/ui/LedgerTable';
import { Panel } from '../components/ui/Panel';
import { integrationsApi } from '../lib/api';
import { describeApiError } from '../lib/apiError';
import { formatDateTime } from '../lib/date';

const COLUMNS = [
  { key: 'received', label: 'Received', className: 'w-[160px]' },
  { key: 'contact', label: 'Contact', className: 'w-[180px]' },
  { key: 'transcript', label: 'Transcript' },
  { key: 'intent', label: 'Intent / Result', align: 'right', className: 'w-[160px]' },
];

export const VoiceLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notImplemented, setNotImplemented] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotImplemented(false);
    try {
      const data = await integrationsApi.getVoiceNotes();
      const list = Array.isArray(data) ? data : data?.voiceNotes ?? data?.logs ?? [];
      setLogs(list);
    } catch (err) {
      if (err?.response?.status === 404) {
        setNotImplemented(true);
        setLogs([]);
      } else {
        setError(describeApiError(err));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const rows = logs.map((item, idx) => (
    <tr key={item.id ?? item._id ?? idx} className="border-b border-rule last:border-b-0">
      <td className="px-5 py-3 text-[12.5px] tabular-nums text-ink/60">
        {item.createdAt || item.receivedAt
          ? formatDateTime(new Date(item.createdAt ?? item.receivedAt))
          : '—'}
      </td>
      <td className="px-5 py-3 text-[13px] font-medium text-ink">
        {item.contactName ?? item.from ?? 'Unknown'}
      </td>
      <td className="px-5 py-3 text-[13px] text-ink/80">
        {item.transcript ?? '—'}
      </td>
      <td className="px-5 py-3 text-right text-[12px] font-semibold text-ink/70">
        {item.intent ?? item.status ?? '—'}
      </td>
    </tr>
  ));

  return (
    <>
      <PageHeader
        title="Voice Logs"
        actions={
          <Button variant="ghost" size="sm" onClick={loadLogs} disabled={loading}>
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      <Panel className="mt-4 overflow-hidden">
        <LedgerTable
          caption="Incoming voice notes"
          columns={COLUMNS}
          rows={rows}
          emptyLabel={
            loading
              ? 'Loading voice logs…'
              : error
                ? 'Could not load voice logs'
                : 'No voice logs yet'
          }
          emptyHint={
            error
              ? error
              : notImplemented
                ? 'The /api/v1/voice-notes endpoint is not active yet. Once the WhatsApp + Whisper pipeline is connected, transcripts and extracted intents will appear here.'
                : 'Incoming WhatsApp voice notes, their transcripts, and extracted intents will appear here.'
          }
          minHeight="min-h-[260px]"
        />
      </Panel>
    </>
  );
};

export default VoiceLogsPage;
