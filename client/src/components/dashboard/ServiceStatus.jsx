import { INTEGRATIONS } from '../../constants/integrations';
import { useConnection } from '../../context/ConnectionContext';
import { Panel } from '../ui/Panel';
import { StatusDisc } from '../ui/StatusDisc';

const STATE_TEXT = {
  success: 'text-ink',
  error: 'text-scarlet-deep',
  pending: 'text-ink/55',
  unknown: 'text-ink/45',
};

const describeDatabase = (status, database) => {
  if (status === 'checking') {
    return {
      key: 'mongodb',
      label: 'MongoDB',
      state: 'Checking…',
      note: 'Probing /health/database',
      tone: 'pending',
    };
  }

  // The database was never probed when the API itself did not answer.
  if (status === 'disconnected') {
    return {
      key: 'mongodb',
      label: 'MongoDB',
      state: 'Not verified',
      note: 'The API did not answer, so the database was not probed',
      tone: 'unknown',
    };
  }

  if (!database) {
    return {
      key: 'mongodb',
      label: 'MongoDB',
      state: 'Not checked',
      note: 'No probe has run yet',
      tone: 'unknown',
    };
  }

  if (database.isConnected) {
    return {
      key: 'mongodb',
      label: 'MongoDB',
      state: 'Connected',
      note: [database.database, database.host].filter(Boolean).join(' on ') || 'Server confirmed',
      tone: 'success',
    };
  }

  return {
    key: 'mongodb',
    label: 'MongoDB',
    state: 'Disconnected',
    note: database.probeError ?? 'The server reports no MongoDB connection',
    tone: 'error',
  };
};

/**
 * Every entry here maps to something that can actually be observed in this
 * build. Integrations that do not exist report "Not configured" — not a fault.
 */
export const ServiceStatus = () => {
  const { status, database } = useConnection();

  const rows = [
    describeDatabase(status, database),
    ...INTEGRATIONS.map(({ key, label, note, configured }) => ({
      key,
      label,
      state: configured ? 'Configured' : 'Not configured',
      note,
      tone: configured ? 'success' : 'unknown',
    })),
  ];

  return (
    <Panel className="overflow-hidden" aria-labelledby="service-status-heading">
      <div className="border-b border-rule px-5 py-3">
        <h2 id="service-status-heading" className="text-[13px] font-semibold text-ink">
          Service status
        </h2>
      </div>
      <ul className="divide-y divide-rule">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-3 px-5 py-3">
            <StatusDisc tone={row.tone} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-ink">{row.label}</span>
              <span className="mt-0.5 block truncate text-[11.5px] text-ink/45">{row.note}</span>
            </span>
            <span className={`shrink-0 text-[12px] font-semibold ${STATE_TEXT[row.tone]}`}>
              {row.state}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
};

export default ServiceStatus;
