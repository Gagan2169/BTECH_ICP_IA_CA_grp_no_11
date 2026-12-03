import { PageHeader } from '../components/layout/PageHeader';
import { LedgerTable } from '../components/ui/LedgerTable';
import { Panel } from '../components/ui/Panel';

const COLUMNS = [
  { key: 'received', label: 'Received', className: 'w-[140px]' },
  { key: 'contact', label: 'Contact', className: 'w-[180px]' },
  { key: 'transcript', label: 'Transcript' },
  { key: 'result', label: 'Result', align: 'right', className: 'w-[140px]' },
];

export const VoiceLogsPage = () => (
  <>
    <PageHeader title="Voice Logs" />

    <Panel className="mt-4 overflow-hidden">
      <LedgerTable
        caption="Incoming voice notes"
        columns={COLUMNS}
        rows={[]}
        emptyLabel="No voice logs"
        emptyHint="Incoming WhatsApp voice notes, their Whisper transcripts and the extracted entry will be listed here once those services are connected."
        minHeight="min-h-[260px]"
      />
    </Panel>

    <p className="mt-3 text-[11.5px] text-ink/40">
      Nothing is downloaded or transcribed yet, so this list has no source.
    </p>
  </>
);

export default VoiceLogsPage;
