import { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { PageHeader } from '../components/layout/PageHeader';
import { Button } from '../components/ui/Button';
import { DetailList } from '../components/ui/DetailList';
import { Panel } from '../components/ui/Panel';
import { CURRENCY_LABEL, CURRENCY_SAMPLE, INTEGRATIONS } from '../constants/integrations';
import { useAuth } from '../context/AuthContext';
import { useConnection } from '../context/ConnectionContext';
import { API_BASE_URL, DATABASE_HEALTH_PATH, HEALTH_PATH, integrationsApi } from '../lib/api';
import { CONNECTION_LABELS } from '../lib/connection';
import { formatINR } from '../lib/currency';
import { formatDateTime } from '../lib/date';

export const SettingsPage = () => {
  const { status, checkedAt, database, check, message } = useConnection();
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
    ...INTEGRATIONS.map(({ label, note, configured }) => ({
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

      <p className="mt-4 text-[11.5px] leading-relaxed text-ink/40">
        Client variables come from client/.env. Both .env files are ignored by git; commit the
        matching .env.example files instead.
      </p>
    </>
  );
};

export default SettingsPage;
