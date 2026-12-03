import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Upload } from 'lucide-react';
import { Link } from 'react-router-dom';
import { submitVoiceInput } from '../../lib/voiceInputApi';
import { describeApiError } from '../../lib/apiError';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';

const MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/ogg',
  'audio/mp4',
];

const createRequestId = () => {
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID();
  throw new Error('This browser cannot create a secure upload id. Update your browser and try again.');
};

export const VoiceInputCard = ({ onProcessed }) => {
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [recording, setRecording] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!recording) return undefined;
    return () => URL.revokeObjectURL(recording.url);
  }, [recording]);

  useEffect(() => () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const startRecording = async () => {
    setError(null);
    setResult(null);
    setRecording(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is not supported in this browser. Use a recent browser over HTTPS or localhost.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onerror = () => {
        setError('Recording stopped unexpectedly. Please try again.');
        setIsRecording(false);
        stream.getTracks().forEach((track) => track.stop());
      };
      recorder.onstop = () => {
        setIsRecording(false);
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        const recording = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        chunksRef.current = [];
        if (!recording.size) {
          setError('The recording was empty. Please record again.');
          return;
        }
        try {
          const requestId = createRequestId();
          setRecording({
            audio: recording,
            url: URL.createObjectURL(recording),
            requestId,
          });
        } catch (recordingError) {
          setError(recordingError.message);
        }
      };
      recorderRef.current = recorder;
      recorder.start(1000);
      setIsRecording(true);
    } catch (recordingError) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setError(
        recordingError.name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow microphone access in your browser and try again.'
          : recordingError.message || 'Could not access the microphone.',
      );
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop();
    }
  };

  const uploadRecording = async () => {
    if (!recording) return;
    setIsUploading(true);
    setError(null);
    try {
      const processed = await submitVoiceInput(recording.audio, recording.requestId);
      setResult(processed);
      onProcessed?.();
    } catch (uploadError) {
      setError(describeApiError(uploadError));
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Panel className="mt-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold text-ink">Record a voice command</h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink/50">
            Speak in Hindi or Hinglish. Local Whisper transcribes the audio; Ollama then extracts the command.
          </p>
        </div>
        {isRecording ? (
          <Button size="sm" variant="danger" onClick={stopRecording}>
            <Square className="size-3.5 fill-current" aria-hidden="true" />
            Stop recording
          </Button>
        ) : (
          <Button size="sm" onClick={startRecording} disabled={isUploading}>
            <Mic className="size-4" aria-hidden="true" />
            Start recording
          </Button>
        )}
      </div>

      {isRecording ? (
        <p role="status" className="mt-3 flex items-center gap-2 text-[12px] font-medium text-scarlet-deep">
          <span className="size-2 animate-pulse rounded-full bg-scarlet" aria-hidden="true" />
          Recording — select Stop recording when finished.
        </p>
      ) : null}

      {recording ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-container border border-rule bg-paper-soft p-3">
          <audio
            controls
            src={recording.url}
            className="h-9 min-w-[220px] flex-1"
            onError={() => setError('The recording is saved, but this browser could not play its preview. You can still send it for processing.')}
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={uploadRecording}
            disabled={isUploading || (Boolean(result) && !result.processing)}
          >
            <Upload className="size-3.5" aria-hidden="true" />
            {isUploading
              ? 'Processing…'
              : result?.processing
                ? 'Check status'
                : result
                  ? 'Processed'
                  : 'Send for processing'}
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 border-l-2 border-scarlet bg-scarlet-soft px-3 py-2 text-[12px] text-scarlet-deep">
          {error}
        </p>
      ) : null}

      {result ? (
        <div role="status" className="mt-4 border border-rule bg-paper-soft px-3 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/45">
            {result.processing
              ? 'Processing'
              : result.status === 'NEEDS_CONFIRMATION'
                ? 'Needs confirmation'
                : 'Processing result'}
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink">
            {result.transcript || 'No transcript was produced.'}
          </p>
            {result.error ? (
              <p className="mt-2 break-words border-l-2 border-scarlet bg-scarlet-soft px-3 py-2 text-[11.5px] text-scarlet-deep">
                Processing error: {result.error}
              </p>
            ) : null}
            {result.error && result.logId ? (
              <Link
                to={`/voice-logs?focus=${result.logId}`}
                className="mt-2 inline-flex text-[11.5px] font-semibold text-ink underline underline-offset-2"
              >
                Open the saved recording to process it again
              </Link>
            ) : null}
          {result.reply ? <p className="mt-2 text-[12.5px] font-medium leading-relaxed text-ink">{result.reply}</p> : null}
            {result.contactCreated && result.contactId ? (
              <Link
                to={`/contacts/${result.contactId}`}
                className="mt-2 inline-flex text-[11.5px] font-semibold text-ink underline underline-offset-2"
              >
                Customer added — open to add a phone number
              </Link>
            ) : null}
          {result.status === 'NEEDS_CONFIRMATION' ? (
              <p className="mt-1 text-[11.5px] text-ink/50">
                <Link to="/pending-actions" className="font-semibold underline underline-offset-2">
                  Review this entry in Pending Actions
                </Link>{' '}
                before it changes the ledger.
              </p>
          ) : null}
        </div>
      ) : null}
    </Panel>
  );
};

export default VoiceInputCard;
