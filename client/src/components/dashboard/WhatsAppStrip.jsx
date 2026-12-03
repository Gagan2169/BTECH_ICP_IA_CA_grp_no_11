import { Link } from 'react-router-dom';
import { Panel } from '../ui/Panel';
import { formatDateTime } from '../../lib/date';

/** Connection facts taken straight from the dashboard payload. */
export const WhatsAppStrip = ({ whatsapp }) => {
  const connected = Boolean(whatsapp?.connected);

  return (
    <Panel className="overflow-hidden" aria-labelledby="whatsapp-strip-heading">
      <div className="flex items-baseline justify-between gap-2 border-b border-rule px-5 py-3">
        <h2 id="whatsapp-strip-heading" className="text-[13px] font-semibold text-ink">
          WhatsApp
        </h2>
        <Link
          to="/whatsapp"
          className="text-[11.5px] font-semibold text-ink underline decoration-ink/25 underline-offset-2 hover:decoration-ink"
        >
          Manage
        </Link>
      </div>

      <div className="px-5 py-3">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <span
            className={`size-1.5 rounded-full ${
              connected ? 'bg-credit' : whatsapp?.status === 'error' ? 'bg-scarlet' : 'bg-ink/30'
            }`}
            aria-hidden="true"
          />
          {connected ? 'Connected' : 'Not connected'}
        </p>
        <p className="mt-1 text-[11.5px] tabular-nums text-ink/45">
          {whatsapp?.linkedNumber ? `Linked ${whatsapp.linkedNumber}` : 'No linked number'}
        </p>
        <p className="mt-0.5 text-[11.5px] text-ink/35">
          {whatsapp?.status === 'ready'
            ? `Ready since the client started`
            : `State: ${whatsapp?.status ?? 'unknown'}`}
        </p>
        {whatsapp?.lastError ? (
          <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-scarlet-deep">
            {whatsapp.lastError}
          </p>
        ) : null}
        {whatsapp?.connectedAt ? null : null}
      </div>
    </Panel>
  );
};

export default WhatsAppStrip;
