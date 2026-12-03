<<<<<<< HEAD
import { useState } from 'react';
import { Link } from 'react-router-dom';
=======
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
import { BalanceBand } from '../components/dashboard/BalanceBand';
import { PendingPreview } from '../components/dashboard/PendingPreview';
import { QuickActions } from '../components/dashboard/QuickActions';
import { RecentTransactions } from '../components/dashboard/RecentTransactions';
import { TodayPanel } from '../components/dashboard/TodayPanel';
import { WhatsAppStrip } from '../components/dashboard/WhatsAppStrip';
import { ContactFormModal } from '../components/contacts/ContactFormModal';
import { EntrySheet } from '../components/ledger/EntrySheet';
import { PageHeader } from '../components/layout/PageHeader';
<<<<<<< HEAD
import { useDashboardSummary } from '../hooks/useDashboardSummary';

export const DashboardPage = () => {
  const { summary, status, error, reload } = useDashboardSummary();

  const [entryType, setEntryType] = useState(null);
  const [contactOpen, setContactOpen] = useState(false);

  const pendingCount = summary?.pendingCount ?? 0;
=======
import { Button } from '../components/ui/Button';
import { dashboardApi } from '../lib/api';
import { describeApiError } from '../lib/apiError';

export const DashboardPage = () => {
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await dashboardApi.getSummary();
      setSummary(data);
    } catch (err) {
      setError(describeApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901

  return (
    <>
      <PageHeader
<<<<<<< HEAD
        title="Overview"
        actions={
          <Link
            to="/pending-actions"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink/20 px-3.5 text-[12.5px] font-semibold text-ink transition-colors hover:border-ink/45 hover:bg-paper-soft"
          >
            {pendingCount > 0 ? `${pendingCount} pending` : 'Pending actions'}
          </Link>
=======
        title="Dashboard"
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={loadDashboard}
            disabled={loading}
            aria-label="Refresh dashboard"
          >
            <RefreshCw className={`size-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </Button>
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
        }
      />

      <BalanceBand summary={summary} status={status} error={error} onRetry={reload} />

      <QuickActions onRecord={setEntryType} onAddContact={() => setContactOpen(true)} />

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <TodayPanel summary={summary} status={status} />
        <PendingPreview />
        <WhatsAppStrip whatsapp={summary?.whatsapp} />
      </div>

<<<<<<< HEAD
      <RecentTransactions summary={summary} status={status} />
=======
      <BalanceBand summary={summary} loading={loading} error={error} />
      <RecentTransactions
        transactions={summary?.recentTransactions ?? []}
        loading={loading}
        error={error}
      />
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901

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
