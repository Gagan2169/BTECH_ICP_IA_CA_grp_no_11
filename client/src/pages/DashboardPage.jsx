import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BalanceBand } from '../components/dashboard/BalanceBand';
import { PendingPreview } from '../components/dashboard/PendingPreview';
import { QuickActions } from '../components/dashboard/QuickActions';
import { RecentTransactions } from '../components/dashboard/RecentTransactions';
import { TodayPanel } from '../components/dashboard/TodayPanel';
import { VoiceInputCard } from '../components/dashboard/VoiceInputCard';
import { ChatInputCard } from '../components/dashboard/ChatInputCard';
import { WhatsAppStrip } from '../components/dashboard/WhatsAppStrip';
import { ContactFormModal } from '../components/contacts/ContactFormModal';
import { EntrySheet } from '../components/ledger/EntrySheet';
import { PageHeader } from '../components/layout/PageHeader';
import { useDashboardSummary } from '../hooks/useDashboardSummary';

export const DashboardPage = () => {
  const { summary, status, error, reload } = useDashboardSummary();
  const [entryType, setEntryType] = useState(null);
  const [contactOpen, setContactOpen] = useState(false);
  const pendingCount = summary?.pendingCount ?? 0;

  return (
    <>
      <PageHeader
        title="Ledger"
        actions={
          <Link
            to="/pending-actions"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/20 px-3.5 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/45 hover:bg-paper-soft"
          >
            {pendingCount > 0 ? `${pendingCount} pending` : 'Pending actions'}
          </Link>
        }
      />
      <BalanceBand summary={summary} status={status} error={error} onRetry={reload} />
      <QuickActions onRecord={setEntryType} onAddContact={() => setContactOpen(true)} />
      <VoiceInputCard onProcessed={reload} />
      <ChatInputCard onProcessed={reload} />

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <TodayPanel summary={summary} status={status} />
        <PendingPreview />
        <WhatsAppStrip whatsapp={summary?.whatsapp} />
      </div>

      <RecentTransactions summary={summary} status={status} />
      <EntrySheet
        open={Boolean(entryType)}
        onClose={() => setEntryType(null)}
        initialType={entryType ?? 'ADD_CREDIT'}
        onRecorded={reload}
      />
      <ContactFormModal open={contactOpen} onClose={() => setContactOpen(false)} onSaved={reload} />
    </>
  );
};

export default DashboardPage;
