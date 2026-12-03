import { useConnection } from '../../context/ConnectionContext';
import { API_BASE_URL, HEALTH_PATH } from '../../lib/api';
import {
  CONNECTION_LABELS,
  connectionTone,
} from '../../lib/connection';
import { formatTime } from '../../lib/date';
import { Button } from '../ui/Button';
import { StatusDisc } from '../ui/StatusDisc';

/**
 * The primary object of the dashboard: the result of the last real health
 * request. It never claims a state that was not observed.
 */
export const ConnectionPanel = ({ onOpenDetails }) => {
  const { status, checkedAt, error, request, check } = useConnection();
  const isChecking = status === 'checking';

  return (
    <div className="plaque">
      <div className="plaque-inner flex h-full flex-col p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-semibold uppercase tracking-[0.09em] text-ink/40">
            Backend API
          </span>
          {request?.httpStatus ? (
            <span className="font-mono text-[11px] text-ink/40">HTTP {request.httpStatus}</span>
          ) : null}
        </div>

        <div className="mt-4 flex items-start gap-3">
          <StatusDisc tone={connectionTone(status)} size="lg" />
          <div className="min-w-0">
            <p
              aria-live="polite"
              className="font-display text-[26px] leading-[1.05] tracking-[-0.02em] text-ink sm:text-[29px]"
            >
              {CONNECTION_LABELS[status]}
            </p>
            <p className="mt-2 font-mono text-[11.5px] text-ink/40">
              {API_BASE_URL}
              {HEALTH_PATH}
            </p>
          </div>
        </div>

        {error ? (
          <p className="mt-4 border-l-2 border-scarlet bg-scarlet-soft px-3 py-2 text-[12px] leading-relaxed text-scarlet-deep">
            {error}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button onClick={check} isLoading={isChecking} disabled={isChecking}>
            {isChecking ? 'Checking…' : 'Check backend'}
          </Button>
          <Button variant="secondary" onClick={onOpenDetails} disabled={!request}>
            View request details
          </Button>
        </div>

        <p className="mt-auto pt-4 text-[11.5px] text-ink/40">
          {checkedAt ? `Last attempt at ${formatTime(checkedAt)}` : 'No request made yet'}
        </p>
      </div>
    </div>
  );
};

export default ConnectionPanel;
