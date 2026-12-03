import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { BalanceBand } from '../components/dashboard/BalanceBand';
import { ConnectionPanel } from '../components/dashboard/ConnectionPanel';
import { RecentTransactions } from '../components/dashboard/RecentTransactions';
import { RequestDetailsDrawer } from '../components/dashboard/RequestDetailsDrawer';
import { ServiceStatus } from '../components/dashboard/ServiceStatus';
import { PageHeader } from '../components/layout/PageHeader';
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

  return (
    <>
      <PageHeader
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
        }
      />

      <div className="mt-4 grid gap-4 lg:mt-5 lg:grid-cols-[minmax(0,416px)_minmax(0,1fr)]">
        <ConnectionPanel onOpenDetails={() => setDrawerOpen(true)} />
        <ServiceStatus />
      </div>

      <BalanceBand summary={summary} loading={loading} error={error} />
      <RecentTransactions
        transactions={summary?.recentTransactions ?? []}
        loading={loading}
        error={error}
      />

      <RequestDetailsDrawer open={isDrawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
};

export default DashboardPage;
