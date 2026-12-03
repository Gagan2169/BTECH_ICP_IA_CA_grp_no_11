import { useState } from 'react';
import { BalanceBand } from '../components/dashboard/BalanceBand';
import { ConnectionPanel } from '../components/dashboard/ConnectionPanel';
import { RecentTransactions } from '../components/dashboard/RecentTransactions';
import { RequestDetailsDrawer } from '../components/dashboard/RequestDetailsDrawer';
import { ServiceStatus } from '../components/dashboard/ServiceStatus';
import { PageHeader } from '../components/layout/PageHeader';

export const DashboardPage = () => {
  const [isDrawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      <PageHeader title="Dashboard" />

      <div className="mt-4 grid gap-4 lg:mt-5 lg:grid-cols-[minmax(0,416px)_minmax(0,1fr)]">
        <ConnectionPanel onOpenDetails={() => setDrawerOpen(true)} />
        <ServiceStatus />
      </div>

      <BalanceBand />
      <RecentTransactions />

      <RequestDetailsDrawer open={isDrawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
};

export default DashboardPage;
