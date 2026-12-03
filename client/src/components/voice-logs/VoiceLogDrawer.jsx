import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, RotateCw, Volume2 } from 'lucide-react';
import { Button } from '../ui/Button';
import { Drawer } from '../ui/Drawer';
import { Amount } from '../ui/Amount';
import { intentLabel, voiceStatus } from '../../constants/voiceLogs';
import { formatDateTime, formatDuration } from '../../lib/date';
import { describeApiError } from '../../lib/apiError';
import { fetchVoiceAudioUrl, reprocessVoiceLog } from '../../lib/voiceLogsApi';

const Row = ({ label, value, mono = false }) => (
  <div className="grid grid-cols-[132px_minmax(0,1fr)] items-baseline gap-3 border-b border-rule py-2.5 last:border-0">
    <dt className="text-[11px] font-semibold uppercase tracking-[0.05em] text-ink/40">{label}</dt>
    <dd className={`min-w-0 text-[12.5px] leading-relaxed text-ink ${mono ? 'font-mono text-[11.5px]' : ''}`}>
      {value ?? '—'}
    </dd>
  </div>
);

/**
 * Complete processing detail for one message. The audio is fetched with the
 * bearer token and played from a blob URL, so the file is never public.
 */
export const VoiceLogDrawer = ({ log, open, onClose, onProcessed }) => {
  const [audioUrl, setAudioUrl] = useState(null);
  const [audioError, setAudioError] = useState(null);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [isReprocessing, setIsReprocessing] = useState(false);
  const [reprocessError, setReprocessError] = useState(null);

  useEffect(() => {
    setAudioUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return null;
    });
    setAudioError(null);
    setReprocessError(null);
    setIsReprocessing(false);
  }, [log?.id]);

  if (!log) return null;

  const status = voiceStatus(log.status);

  const loadAudio = async () => {
    setIsLoadingAudio(true);
    setAudioError(null);
    try {
      setAudioUrl(await fetchVoiceAudioUrl(log.id));
    } catch (error) {
      setAudioError(describeApiError(error));
    } finally {
      setIsLoadingAudio(false);
    }
  };

  const runAgain = async () => {
    setIsReprocessing(true);
    setReprocessError(null);
    try {
      const updated = await reprocessVoiceLog(log.id);
      if (onProcessed) onProcessed(updated);
    } catch (error) {
      setReprocessError(describeApiError(error));
    } finally {
      setIsReprocessing(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={`${log.kind === 'voice' ? 'Voice note' : 'Text message'} from ${log.senderNumber || 'unknown sender'}`}
      description={`${formatDateTime(log.receivedAt) ?? '—'} · ${status.label}`}
    >
      <section aria-labelledby="voice-source">
        <h3 id="voice-source" className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/45">
          Source message
        </h3>

        {log.kind === 'voice' ? (
          <div className="mb-3 rounded-container border border-rule bg-paper-soft px-3 py-3">
            {audioUrl ? (
              <audio controls src={audioUrl} className="w-full" />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="min-w-0 text-[12px] text-ink/55">
                  <span className="font-medium text-ink">{log.audio.fileName || 'Recording'}</span>
                  {log.audio.durationSeconds ? ` · ${log.audio.durationSeconds.toFixed(1)}s` : ''}
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={loadAudio}
                  isLoading={isLoadingAudio}
                  disabled={isLoadingAudio || !log.audio.available}
                >
                  <Volume2 className="size-3.5" aria-hidden="true" />
                  {log.audio.available ? 'Play audio' : 'Audio not kept'}
                </Button>
              </div>
            )}
            {audioError ? <p className="mt-2 text-[11.5px] text-scarlet-deep">{audioError}</p> : null}
            {!audioUrl && !log.audio.available ? (
              <p className="mt-2 text-[11.5px] leading-relaxed text-ink/40">
                The recording is not stored on the server for this message. The file name is kept for reference.
              </p>
            ) : null}
          </div>
        ) : null}

        <dl>
          <Row label="Sender" value={log.senderNumber || '—'} mono />
          <Row label="Source" value={log.source === 'DASHBOARD' ? 'Dashboard microphone' : 'WhatsApp'} />
          <Row label="Customer" value={log.contactName || log.ai.contactName || log.ai.name || 'Unmatched'} />
          {log.ai.contactCreated ? <Row label="Customer created" value="Yes — add a phone number from Contacts" /> : null}
          <Row label="Message id" value={log.waMessageId || '—'} mono />
        </dl>
      </section>

      <section className="mt-5" aria-labelledby="voice-transcript">
        <h3 id="voice-transcript" className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/45">
          Transcript
        </h3>
        {log.transcript.text ? (
          <blockquote className="rounded-container bg-paper-soft px-3 py-2.5 text-[13px] leading-relaxed text-ink">
            “{log.transcript.text}”
          </blockquote>
        ) : (
          <p className="text-[12.5px] text-ink/40">No transcript was produced.</p>
        )}

        <dl className="mt-2">
          <Row label="Intent" value={intentLabel(log.ai.intent)} />
          <Row label="Customer name" value={log.ai.name} />
          <Row
            label="Amount"
            value={log.ai.amountPaise ? <Amount paise={log.ai.amountPaise} /> : 'Not extracted'}
          />
          <Row label="Amount source" value={log.ai.amountSource} />
          <Row label="Confidence" value={log.ai.confidence != null ? log.ai.confidence.toFixed(2) : null} />
          <Row label="Note" value={log.ai.note} />
        </dl>
      </section>

      <section className="mt-5" aria-labelledby="voice-processing">
        <h3 id="voice-processing" className="mb-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink/45">
          Processing
        </h3>
        <dl>
          <Row label="Status" value={status.label} />
          <Row label="Processed" value={formatDateTime(log.processedAt)} />
          <Row label="Total time" value={formatDuration(log.durationMs)} />
          <Row label="Convert" value={formatDuration(log.timings.convert)} />
          <Row label="Speech to text" value={formatDuration(log.timings.stt)} />
          <Row label="Language model" value={formatDuration(log.timings.llm)} />
          <Row label="Language" value={log.transcript.language} />
          <Row
            label="Reasons"
            value={log.ai.reasons.length ? log.ai.reasons.join(', ') : 'None recorded'}
          />
        </dl>

        {log.errorMessage ? (
          <div className="mt-3 border border-scarlet/30 bg-scarlet-soft px-3 py-2.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-scarlet-deep">Error</p>
            <p className="mt-1 break-words text-[12px] leading-relaxed text-scarlet-deep">{log.errorMessage}</p>
          </div>
        ) : null}

        {log.kind === 'voice' && log.status === 'FAILED' && log.audio.available ? (
          <div className="mt-3 border-t border-rule pt-3">
            <p className="text-[11.5px] leading-relaxed text-ink/45">
              The recording is still on the server. Once the missing tool is installed, process it again instead of
              sending it from WhatsApp a second time.
            </p>
            <div className="mt-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={runAgain}
                isLoading={isReprocessing}
                disabled={isReprocessing}
              >
                <RotateCw className="size-3.5" aria-hidden="true" />
                Process again
              </Button>
            </div>
            {reprocessError ? <p className="mt-2 text-[11.5px] text-scarlet-deep">{reprocessError}</p> : null}
          </div>
        ) : null}
      </section>

      {log.pendingActionId || log.entryId ? (
        <section className="mt-5 flex flex-wrap gap-2" aria-label="Related records">
          {log.pendingActionId ? (
            <Link
              to={`/pending-actions?focus=${log.pendingActionId}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 px-3 py-1.5 text-[12px] font-semibold text-ink transition-colors hover:border-ink/45 hover:bg-paper-soft"
            >
              <Download className="size-3.5 rotate-180" aria-hidden="true" />
              Open pending action
            </Link>
          ) : null}
          {log.entryId && log.contactId ? (
            <Link
              to={`/contacts/${log.contactId}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 px-3 py-1.5 text-[12px] font-semibold text-ink transition-colors hover:border-ink/45 hover:bg-paper-soft"
            >
              Open customer ledger
            </Link>
          ) : null}
        </section>
      ) : null}
    </Drawer>
  );
};

export default VoiceLogDrawer;
