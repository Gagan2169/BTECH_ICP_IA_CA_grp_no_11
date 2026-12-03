import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
import { getVoiceLog } from '../lib/voiceLogsApi';

const pipelineProblems = (health) => {
  if (!health) return [];
  const problems = [];
  if (health.error) problems.push(health.error);
  if (health.ffmpeg?.ok === false) problems.push(health.ffmpeg.error ?? 'ffmpeg unavailable');
  if (health.stt?.ok === false) problems.push(health.stt.error ?? 'Speech to text is unavailable');
  if (health.ollama?.ok === false) problems.push(health.ollama.error ?? 'Ollama unavailable');
  return problems;
};

const statusDot = (status) => {
  if (status === 'COMPLETED') return 'bg-credit';
  if (status === 'FAILED') return 'bg-scarlet';
  if (status === 'NEEDS_CONFIRMATION') return 'bg-debit';
  return 'bg-ink/30';
};

export const VoiceLogsPage = () => {
  const [group, setGroup] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [searchParams] = useSearchParams();
  const { data, status, error, reload } = useVoiceLogs({ group, search, page, limit: 25 });
  const aiHealth = useAiHealth();
  const logs = data?.logs ?? [];
  const isLoading = status === 'loading';
  const problems = useMemo(() => pipelineProblems(aiHealth.data), [aiHealth.data]);
  const focusId = searchParams.get('focus');

  // A dashboard recording links straight here so it can be processed again.
  useEffect(() => {
    if (!focusId || selected) return;
    const inPage = logs.find((log) => log.id === focusId);
    if (inPage) {
      setSelected(inPage);
      return;
    }
    let active = true;
    getVoiceLog(focusId)
      .then((log) => { if (active) setSelected(log); })
      .catch(() => { /* the row may not be reachable any more; the list is still usable */ });
    return () => { active = false; };
  }, [focusId, logs, selected]);

  const changeGroup = (nextGroup) => {
    setGroup(nextGroup);
    setPage(1);
  };
  const changeSearch = (nextSearch) => {
    setSearch(nextSearch);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Voice Logs"
        description="Every WhatsApp message the AI tried to read, including the ones that failed."
        actions={
          <Button size="sm" variant="secondary" onClick={reload} isLoading={status === 'refreshing'}>
            <RefreshCw className="size-3.5" aria-hidden="true" />
            Refresh
          </Button>
        }
      />

      {problems.length > 0 ? (
        <div className="mt-4 flex items-start gap-2.5 border border-rule bg-paper-soft px-4 py-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-debit" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-[12.5px] font-semibold text-ink">AI pipeline is not ready on this server</p>
            <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-4 text-[11.5px] leading-relaxed text-ink/55">
              {problems.map((problem) => <li key={problem} className="break-words">{problem}</li>)}
            </ul>
            <p className="mt-1 text-[11.5px] leading-relaxed text-ink/40">
              Incoming messages are still logged here with their real error, and nothing is recorded in the khata.
            </p>
          </div>
        </div>
      ) : null}

      <Panel className="mt-4 overflow-hidden" aria-labelledby="message-counts-heading">
        <div className="border-b border-rule px-4 py-3 sm:px-5">
          <h2 id="message-counts-heading" className="text-[13px] font-semibold text-ink">
            WhatsApp messages received
          </h2>
          <p className="mt-0.5 text-[11px] text-ink/45">Includes messages that failed or need confirmation.</p>
        </div>
        <dl className="grid grid-cols-3 divide-x divide-rule">
          {[
            { key: 'total', label: 'Total' },
            { key: 'text', label: 'Text messages' },
            { key: 'voice', label: 'Voice notes' },
          ].map(({ key, label }) => (
            <div key={key} className="px-4 py-3 sm:px-5">
              <dt className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-ink/40">{label}</dt>
              <dd className="mt-1 text-[21px] font-semibold tabular-nums text-ink">
                {data?.messageCounts ? data.messageCounts[key] : '—'}
              </dd>
            </div>
          ))}
        </dl>
      </Panel>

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
              onChange={(event) => changeSearch(event.target.value)}
              placeholder="Search sender, transcript or name"
              aria-label="Search voice logs"
              className="h-9 w-full rounded-container border border-rule bg-paper pl-9 pr-3 text-[13px] text-ink outline-hidden placeholder:text-ink/35 focus:border-ink"
            />
          </div>
          <FilterTabs
            options={VOICE_FILTERS}
            value={group}
            onChange={changeGroup}
            counts={data?.counts}
            label="Processing status"
          />
        </div>

        {error ? <ErrorNotice message={error} onRetry={reload} className="border-x-0 border-t-0" /> : null}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <caption className="sr-only">Incoming WhatsApp messages and their processing status</caption>
            <thead>
              <tr className="bg-paper-soft">
                <th scope="col" className="w-[164px] border-b border-rule px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 sm:px-5">Received</th>
                <th scope="col" className="w-[132px] border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">From</th>
                <th scope="col" className="w-[168px] border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">Status</th>
                <th scope="col" className="border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">Transcript</th>
                <th scope="col" className="w-[130px] border-b border-rule px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">Intent</th>
                <th scope="col" className="w-[118px] border-b border-rule px-4 py-2.5 text-right text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45 sm:px-5">Amount</th>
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
                      action={search ? (
                        <Button size="sm" variant="secondary" onClick={() => changeSearch('')}>Clear search</Button>
                      ) : null}
                    />
                  </td>
                </tr>
              ) : logs.map((log) => {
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
                        {log.source === 'DASHBOARD' ? 'Dashboard recording' : log.kind}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-[12px] tabular-nums text-ink/60">{log.senderNumber || '—'}</td>
                    <td className="px-3 py-3">
                      <span className="flex items-center gap-1.5">
                        <span className={`size-1.5 shrink-0 rounded-full ${statusDot(log.status)}`} aria-hidden="true" />
                        <span className={`text-[12px] font-medium ${state.tone}`}>{state.label}</span>
                      </span>
                      {log.errorMessage ? (
                        <span className="mt-0.5 line-clamp-1 block text-[10.5px] text-ink/40">{log.errorMessage}</span>
                      ) : null}
                    </td>
                    <td className="max-w-[280px] px-3 py-3 text-[12.5px] text-ink/70">
                      <span className="line-clamp-2">{log.transcript.text || '—'}</span>
                    </td>
                    <td className="px-3 py-3 text-[12.5px] text-ink/60">
                      {log.ai.intent ? intentLabel(log.ai.intent) : '—'}
                      {log.ai.contactName || log.ai.name ? (
                        <span className="mt-0.5 block text-[11px] text-ink/35">{log.ai.contactName || log.ai.name}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right text-[13px] font-semibold sm:px-5">
                      {log.ai.amountPaise ? <Amount paise={log.ai.amountPaise} /> : <span className="text-ink/30">—</span>}
                    </td>
                  </tr>
                );
              })}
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

      <VoiceLogDrawer
        log={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        onProcessed={(updated) => {
          setSelected(updated);
          reload();
        }}
      />
    </>
  );
};

export default VoiceLogsPage;
