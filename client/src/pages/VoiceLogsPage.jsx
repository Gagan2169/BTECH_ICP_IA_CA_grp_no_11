<<<<<<< HEAD
import { useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw, Search } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { VoiceLogDrawer } from '../components/voice-logs/VoiceLogDrawer';
import { Amount } from '../components/ui/Amount';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorNotice } from '../components/ui/ErrorNotice';
import { FilterTabs } from '../components/ui/FilterTabs';
import { Pagination } from '../components/ui/Pagination';
import { Panel } from '../components/ui/Panel';
import { SkeletonRows } from '../components/ui/Skeleton';
import { VOICE_FILTERS, intentLabel, voiceStatus } from '../constants/voiceLogs';
import { useAiHealth } from '../hooks/useAiHealth';
import { useVoiceLogs } from '../hooks/useVoiceLogs';
import { formatDateTime } from '../lib/date';

/** Turns the /health/ai payload into the facts that are actually failing. */
const pipelineProblems = (health) => {
  if (!health) return [];
  const problems = [];

  if (health.error) problems.push(health.error);
  if (health.ffmpeg && health.ffmpeg.ok === false) problems.push(health.ffmpeg.error ?? 'ffmpeg unavailable');
  if (health.ollama && health.ollama.ok === false) problems.push(health.ollama.error ?? 'Ollama unavailable');

  return problems;
};

export const VoiceLogsPage = () => {
  const [group, setGroup] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const { data, status, error, reload } = useVoiceLogs({ group, search, page, limit: 25 });
  const aiHealth = useAiHealth();

  const logs = data?.logs ?? [];
  const counts = data?.counts;
  const isLoading = status === 'loading';
  const problems = useMemo(() => pipelineProblems(aiHealth.data), [aiHealth.data]);
=======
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
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901

  return (
    <>
      <PageHeader
        title="Voice Logs"
<<<<<<< HEAD
        description="Every WhatsApp message the AI tried to read, including the ones that failed."
        actions={
          <Button size="sm" variant="secondary" onClick={reload} isLoading={status === 'refreshing'}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
=======
        actions={
          <Button variant="ghost" size="sm" onClick={loadLogs} disabled={loading}>
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
            Refresh
          </Button>
        }
      />

<<<<<<< HEAD
      {problems.length ? (
        <div className="mt-4 flex items-start gap-2.5 border border-rule bg-paper-soft px-4 py-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-debit" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-ink">AI pipeline is not ready on this server</p>
            <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4 text-[11.5px] leading-relaxed text-ink/55">
              {problems.map((problem) => (
                <li key={problem} className="break-words">
                  {problem}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[11.5px] leading-relaxed text-ink/40">
              Incoming messages are still logged here with their real error, and nothing is recorded in the khata.
            </p>
          </div>
        </div>
      ) : null}

      <Panel className="mt-4 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-rule px-4 py-3 sm:px-5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/35"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search sender, transcript or name"
              aria-label="Search voice logs"
              className="h-9 w-full rounded-container border border-rule bg-paper pl-9 pr-3 text-[13px] text-ink outline-hidden placeholder:text-ink/35 focus:border-ink"
            />
          </div>

          <FilterTabs
            options={VOICE_FILTERS}
            value={group}
            onChange={(next) => {
              setGroup(next);
              setPage(1);
            }}
            counts={counts}
            label="Processing status"
          />
        </div>

        {error ? <ErrorNotice message={error} onRetry={reload} className="border-x-0 border-t-0" /> : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <caption className="sr-only">Incoming WhatsApp messages and their processing status</caption>
            <thead>
              <tr className="bg-paper-soft">
                <th scope="col" className="w-[164px] border-b border-rule px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 sm:px-5">
                  Received
                </th>
                <th scope="col" className="w-[132px] border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  From
                </th>
                <th scope="col" className="w-[168px] border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Status
                </th>
                <th scope="col" className="border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Transcript
                </th>
                <th scope="col" className="w-[130px] border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
                  Intent
                </th>
                <th scope="col" className="w-[118px] border-b border-rule px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 sm:px-5">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <SkeletonRows rows={6} columns={6} columnWidths={['80%', '70%', '62%', '90%', '58%', '48%']} />
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-0">
                    <EmptyState
                      label={
                        group === 'all'
                          ? 'No messages logged yet'
                          : group === 'successful'
                            ? 'Nothing processed successfully yet'
                            : group === 'failed'
                              ? 'No failed messages'
                              : 'Nothing waiting on you'
                      }
                      hint={
                        search
                          ? 'No message matches that search.'
                          : 'Send a text or voice note to the connected WhatsApp number; it appears here with its processing status.'
                      }
                      action={
                        search ? (
                          <Button size="sm" variant="secondary" onClick={() => setSearch('')}>
                            Clear search
                          </Button>
                        ) : null
                      }
                    />
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const state = voiceStatus(log.status);

                  return (
                    <tr
                      key={log.id}
                      role="link"
                      tabIndex={0}
                      onClick={() => setSelected(log)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          setSelected(log);
                        }
                      }}
                      className="cursor-pointer border-b border-rule transition-colors last:border-0 hover:bg-paper-soft focus:bg-paper-soft focus:outline-hidden"
                    >
                      <td className="px-4 py-3 text-[12px] tabular-nums text-ink/55 sm:px-5">
                        {formatDateTime(log.receivedAt) ?? '—'}
                        <span className="mt-0.5 block text-[10.5px] uppercase tracking-[0.05em] text-ink/30">
                          {log.kind}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[12px] tabular-nums text-ink/60">
                        {log.senderNumber || '—'}
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`size-1.5 shrink-0 rounded-full ${
                              log.status === 'COMPLETED'
                                ? 'bg-credit'
                                : log.status === 'FAILED'
                                  ? 'bg-scarlet'
                                  : log.status === 'NEEDS_CONFIRMATION'
                                    ? 'bg-debit'
                                    : 'bg-ink/30'
                            }`}
                            aria-hidden="true"
                          />
                          <span className={`text-[12px] font-medium ${state.tone}`}>{state.label}</span>
                        </span>
                        {log.errorMessage ? (
                          <span className="mt-0.5 line-clamp-1 block text-[10.5px] text-ink/40">
                            {log.errorMessage}
                          </span>
                        ) : null}
                      </td>
                      <td className="max-w-[280px] px-3 py-3 text-[12.5px] text-ink/70">
                        <span className="line-clamp-2">{log.transcript.text || '—'}</span>
                      </td>
                      <td className="px-3 py-3 text-[12.5px] text-ink/60">
                        {log.ai.intent ? intentLabel(log.ai.intent) : '—'}
                        {log.ai.contactName || log.ai.name ? (
                          <span className="mt-0.5 block text-[11px] text-ink/35">
                            {log.ai.contactName || log.ai.name}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right text-[13px] font-semibold sm:px-5">
                        {log.ai.amountPaise ? <Amount paise={log.ai.amountPaise} /> : <span className="text-ink/30">—</span>}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {data && data.total > 0 ? (
          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            hasMore={data.hasMore}
            onPage={setPage}
          />
        ) : null}
      </Panel>

      <VoiceLogDrawer log={selected} open={Boolean(selected)} onClose={() => setSelected(null)} />
=======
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
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
    </>
  );
};

export default VoiceLogsPage;
