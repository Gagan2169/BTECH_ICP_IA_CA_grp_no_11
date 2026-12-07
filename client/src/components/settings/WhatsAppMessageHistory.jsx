import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Mic, RefreshCw } from 'lucide-react';
import { VoiceLogDrawer } from '../voice-logs/VoiceLogDrawer';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { ErrorNotice } from '../ui/ErrorNotice';
import { Panel } from '../ui/Panel';
import { voiceStatus } from '../../constants/voiceLogs';
import { useVoiceLogs } from '../../hooks/useVoiceLogs';
import { formatDateTime } from '../../lib/date';

const statusTone = (status) => {
  if (status === 'COMPLETED') return 'text-credit';
  if (status === 'FAILED') return 'text-scarlet-deep';
  if (status === 'NEEDS_CONFIRMATION') return 'text-debit';
  return 'text-ink/45';
};

export const WhatsAppMessageHistory = () => {
  const { data, status, error, reload } = useVoiceLogs({ source: 'WHATSAPP', limit: 10 });
  const [selected, setSelected] = useState(null);
  const logs = data?.logs ?? [];

  return (
    <>
      <Panel className="mt-4 overflow-hidden" aria-labelledby="whatsapp-history-title">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-4 py-3 sm:px-5">
          <div>
            <h2 id="whatsapp-history-title" className="text-[13px] font-semibold text-ink">
              Messages from the admin phone
            </h2>
            <p className="mt-0.5 text-[11px] text-ink/45">
              Accepted WhatsApp texts and voice notes, including messages awaiting confirmation or with errors.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {data?.messageCounts ? (
              <span className="text-[11px] tabular-nums text-ink/45">
                {data.messageCounts.text} text · {data.messageCounts.voice} voice
              </span>
            ) : null}
            <Button
              size="sm"
              variant="secondary"
              onClick={reload}
              isLoading={status === 'refreshing'}
              aria-label="Refresh WhatsApp message history"
            >
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Refresh
            </Button>
          </div>
        </div>

        {error ? <ErrorNotice message={error} onRetry={reload} className="border-x-0 border-t-0" /> : null}

        {status === 'loading' ? (
          <p role="status" className="px-5 py-6 text-[12px] text-ink/45">Loading WhatsApp messages…</p>
        ) : logs.length === 0 ? (
          <EmptyState
            label="No WhatsApp messages in the history yet"
            hint="New accepted messages from the authorized phone will appear here. Messages skipped by the sender check are shown in the connection diagnostics above."
            minHeight="min-h-[120px]"
          />
        ) : (
          <ul className="divide-y divide-rule">
            {logs.map((log) => {
              const isVoice = log.kind === 'voice';
              const Icon = isVoice ? Mic : MessageSquare;
              const processingStatus = voiceStatus(log.status);
              return (
                <li key={log.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(log)}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-paper-soft focus-visible:bg-paper-soft sm:px-5"
                  >
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-[12px] font-semibold text-ink">
                          {isVoice ? 'Voice note' : 'Text message'}
                        </span>
                        <span className={`text-[11px] font-medium ${statusTone(log.status)}`}>
                          {processingStatus.label}
                        </span>
                        <span className="text-[10.5px] text-ink/40">
                          {formatDateTime(log.receivedAt) ?? '—'}
                        </span>
                      </span>
                      <span className="mt-1 block truncate text-[11px] text-ink/45">
                        From {log.senderNumber || 'unknown number'}
                      </span>
                      <span className="mt-1 line-clamp-2 block break-words text-[12px] leading-relaxed text-ink/70">
                        {log.transcript.text || (isVoice ? 'Open to listen to the voice note.' : 'No message text was saved.')}
                      </span>
                      {log.errorMessage ? (
                        <span className="mt-1 block truncate text-[11px] text-scarlet-deep">
                          {log.errorMessage}
                        </span>
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {data?.total > logs.length ? (
          <div className="border-t border-rule px-4 py-3 text-right sm:px-5">
            <Link
              to="/voice-logs"
              className="text-[11.5px] font-semibold text-ink/60 underline decoration-ink/25 underline-offset-2 hover:text-ink"
            >
              Open all {data.total} messages
            </Link>
          </div>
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

export default WhatsAppMessageHistory;
