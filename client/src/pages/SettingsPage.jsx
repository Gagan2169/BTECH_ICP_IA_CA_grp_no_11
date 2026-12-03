<<<<<<< HEAD
import { useState } from 'react';
=======
import { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901
import { PageHeader } from '../components/layout/PageHeader';
import { ConnectionPanel } from '../components/dashboard/ConnectionPanel';
import { RequestDetailsDrawer } from '../components/dashboard/RequestDetailsDrawer';
import { ServiceStatus } from '../components/dashboard/ServiceStatus';
import { Button } from '../components/ui/Button';
import { DetailList } from '../components/ui/DetailList';
import { Panel } from '../components/ui/Panel';
import { WhatsAppPanel } from '../components/settings/WhatsAppPanel';
import { CURRENCY_LABEL, CURRENCY_SAMPLE, INTEGRATIONS } from '../constants/integrations';
import { useAuth } from '../context/AuthContext';
import { useConnection } from '../context/ConnectionContext';
import { API_BASE_URL, DATABASE_HEALTH_PATH, HEALTH_PATH, integrationsApi } from '../lib/api';
import { CONNECTION_LABELS } from '../lib/connection';
import { formatINR } from '../lib/currency';
import { formatDateTime } from '../lib/date';

export const SettingsPage = () => {
  const { status, checkedAt, database, check, message } = useConnection();
<<<<<<< HEAD
  const { owner, signOut } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const accountItems = [
    { label: 'Name', value: owner?.name ?? '—' },
    { label: 'Email', value: owner?.email ?? '—' },
    { label: 'Created', value: formatDateTime(owner?.createdAt) ?? '—' },
    {
      label: 'Owner id',
      value: owner?.id ?? '—',
      mono: true,
    },
  ];
=======
  const { owner, logout } = useAuth();
  const [waStatus, setWaStatus] = useState('Checking…');

  useEffect(() => {
    let cancelled = false;
    integrationsApi
      .getWaStatus()
      .then((data) => {
        if (cancelled) return;
        setWaStatus(data?.status ?? (data?.connected ? 'Connected' : 'Disconnected'));
      })
      .catch((err) => {
        if (cancelled) return;
        setWaStatus(err?.response?.status === 404 ? 'Not connected (endpoint pending)' : 'Unavailable');
      });
    return () => {
      cancelled = true;
    };
  }, []);
>>>>>>> 5264b81d019c50b2efa957fd7b23a8ea77bbf901

  const connectionItems = [
    { label: 'API base', value: API_BASE_URL, mono: true },
    { label: 'Health path', value: HEALTH_PATH, mono: true },
    { label: 'Database path', value: DATABASE_HEALTH_PATH, mono: true },
    { label: 'Latest result', value: CONNECTION_LABELS[status] },
    { label: 'Last checked', value: formatDateTime(checkedAt) },
    { label: 'Response', value: message ?? 'No message returned' },
    {
      label: 'MongoDB',
      value: database?.state ?? 'Not probed',
      hint: database?.database ? `${database.database} on ${database.host}` : undefined,
    },
    { label: 'WhatsApp bot', value: waStatus },
  ];

  const configurationItems = [
    {
      label: 'Owner account',
      value: owner?.name ?? 'Signed in',
      hint: owner?.email,
    },
    {
      label: 'Currency',
      value: CURRENCY_LABEL,
      hint: `Indian digit grouping, e.g. ${formatINR(CURRENCY_SAMPLE)}`,
    },
    // WhatsApp gets its own panel above, so it is not listed twice.
    ...INTEGRATIONS.filter((integration) => integration.key !== 'whatsapp').map(({ label, note, configured }) => ({
      label,
      value: configured ? 'Configured' : 'Not configured',
      hint: note,
    })),
  ];

  return (
    <>
      <PageHeader
        title="Settings"
        actions={
          <Button variant="ghost" size="sm" onClick={logout}>
            <LogOut className="size-3.5" aria-hidden="true" />
            Sign out
          </Button>
        }
      />

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <WhatsAppPanel />

        <Panel className="p-5">
          <h2 className="text-[13px] font-semibold text-ink">Account</h2>
          <p className="mt-1 mb-4 text-[11.5px] text-ink/45">
            This khata belongs to this owner account only.
          </p>
          <DetailList items={accountItems} />
          <Button size="sm" variant="secondary" className="mt-4" onClick={signOut}>
            Sign out
          </Button>
        </Panel>

        <Panel className="p-5">
          <h2 className="text-[13px] font-semibold text-ink">Backend connection</h2>
          <p className="mt-1 mb-4 text-[11.5px] text-ink/45">
            Values below come from the last health request, not from stored settings.
          </p>
          <DetailList items={connectionItems} />
          <Button
            size="sm"
            className="mt-4"
            onClick={check}
            isLoading={status === 'checking'}
            disabled={status === 'checking'}
          >
            Check backend
          </Button>
        </Panel>

        <Panel className="p-5">
          <h2 className="text-[13px] font-semibold text-ink">Account & Configuration</h2>
          <p className="mt-1 mb-4 text-[11.5px] text-ink/45">
            Server values live in server/.env and are never sent to the browser.
          </p>
          <DetailList items={configurationItems} />
        </Panel>
      </div>

      <h2 className="mt-6 text-[13px] font-semibold text-ink">Backend diagnostics</h2>
      <p className="mt-1 text-[11.5px] text-ink/45">
        Health checks for this deployment. Readiness of the AI pipeline is on the Voice Logs page.
      </p>

      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <ConnectionPanel onOpenDetails={() => setDrawerOpen(true)} />
        <ServiceStatus />
      </div>

      <p className="mt-4 text-[11.5px] leading-relaxed text-ink/40">
        Client variables come from client/.env. Both .env files are ignored by git; commit the
        matching .env.example files instead.
      </p>

      <RequestDetailsDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
};

export default SettingsPage;
