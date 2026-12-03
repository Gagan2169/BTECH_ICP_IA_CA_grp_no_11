import { useEffect, useState } from 'react';
import { Button } from '../ui/Button';
import { Panel } from '../ui/Panel';
import { useWhatsAppStatus } from '../../hooks/useWhatsAppStatus';
import { formatDateTime, formatTime } from '../../lib/date';

/** WhatsApp rotates the QR about this often; used only to describe the code's age. */
const QR_LIFETIME_MS = 20000;

const VIEWS = {
  loading: { label: 'Loading', dot: 'bg-ink/20' },
  disconnected: { label: 'Disconnected', dot: 'bg-ink/25' },
  initializing: { label: 'Initializing', dot: 'bg-ink/35' },
  'awaiting-qr': { label: 'Waiting for QR scan', dot: 'bg-ink/45' },
  'awaiting-pairing': { label: 'Waiting for pairing', dot: 'bg-ink/45' },
  connected: { label: 'Connected', dot: 'bg-ink' },
  failed: { label: 'Connection failed', dot: 'bg-scarlet' },
};

const STATE_MESSAGES = {
  not_initialized: 'The WhatsApp client is not running on this server yet.',
  logged_out: 'No WhatsApp account is linked to this server.',
  disconnected: 'The WhatsApp connection dropped.',
  auth_failure: 'WhatsApp rejected the saved session. Reset it, then connect again.',
  error: 'The WhatsApp client could not start.',
};

const digitsOnly = (value) => String(value).replace(/\D/g, '');

/** Maps the backend's status string onto the six states this screen shows. */
const resolveView = (status, isLoading) => {
  if (!status) return isLoading ? 'loading' : 'failed';

  switch (status.status) {
    case 'ready':
      return 'connected';
    case 'qr_ready':
      return status.pairing?.code ? 'awaiting-pairing' : 'awaiting-qr';
    case 'initializing':
    case 'authenticated':
      return 'initializing';
    case 'not_initialized':
    case 'logged_out':
      return 'disconnected';
    default:
      return 'failed';
  }
};

/** "Generated 18:01:04   refreshes in 12s" — derived from the real timestamp. */
const QrFreshness = ({ generatedAt }) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!generatedAt) return null;

  const age = now - new Date(generatedAt).getTime();
  const secondsLeft = Math.max(0, Math.ceil((QR_LIFETIME_MS - age) / 1000));

  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-ink/40">
      <span className="tabular-nums">Generated {formatTime(generatedAt)}</span>
      <span className="tabular-nums">
        {secondsLeft > 0 ? `refreshes in ${secondsLeft}s` : 'refreshing…'}
      </span>
    </span>
  );
};

export const WhatsAppPanel = () => {
  const {
    status,
    qr,
    isLoading,
    isBusy,
    error,
    connect,
    disconnect,
    pair,
    cancelPairing,
    refresh,
  } = useWhatsAppStatus();

  const [method, setMethod] = useState('qr');
  const [phone, setPhone] = useState('');
  const [pairing, setPairing] = useState(null);
  const [pairingError, setPairingError] = useState(null);

  const view = resolveView(status, isLoading);
  const viewMeta = VIEWS[view];
  const activePairing = pairing ?? status?.pairing ?? null;

  const selectMethod = async (next) => {
    setMethod(next);

    // Pairing mode stops WhatsApp rotating the QR, so going back needs telling the client.
    if (next === 'qr' && (activePairing?.code || status?.pairing?.code)) {
      setPairing(null);
      setPairingError(null);
      try {
        await cancelPairing();
      } catch {
        // The hook surfaces the error above the panel.
      }
    }
  };

  const submitPairing = async (event) => {
    event.preventDefault();
    setPairingError(null);

    const digits = digitsOnly(phone);
    if (digits.length < 10 || digits.length > 15) {
      setPairingError('Enter the full number with country code, digits only.');
      return;
    }

    try {
      setPairing(await pair(digits));
    } catch {
      setPairing(null);
    }
  };

  const renderQrBody = () => (
    <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-start">
      <div className="shrink-0 self-start rounded-container border border-rule bg-paper-soft p-3">
        {qr ? (
          <img
            src={qr}
            alt="WhatsApp link QR code"
            width={200}
            height={200}
            className="size-[190px] sm:size-[200px]"
          />
        ) : (
          <div className="grid size-[190px] place-items-center text-[12px] text-ink/40 sm:size-[200px]">
            Generating…
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <ol className="flex list-none flex-col gap-1.5 text-[12.5px] leading-relaxed text-ink/60">
          <li>1. Open WhatsApp on your phone.</li>
          <li>2. Go to Linked devices.</li>
          <li>3. Tap Link a device.</li>
          <li>4. Scan the QR code.</li>
        </ol>

        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button size="sm" variant="secondary" onClick={refresh} isLoading={isBusy} disabled={isBusy}>
            Refresh QR
          </Button>
          <QrFreshness generatedAt={status?.qrGeneratedAt} />
        </div>
      </div>
    </div>
  );

  const renderPairingBody = () => {
    if (activePairing?.code) {
      return (
        <div className="mt-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink/40">
                Pairing code
              </p>
              <p className="mt-1.5 font-mono text-[28px] leading-none tracking-[0.2em] text-ink">
                {activePairing.code}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => selectMethod('qr')}
                isLoading={isBusy}
                disabled={isBusy}
              >
                Back to QR code
              </Button>
              <Button
                size="sm"
                variant="quiet"
                onClick={() => pair(activePairing.phone).catch(() => {})}
                disabled={isBusy}
              >
                New code
              </Button>
            </div>
          </div>

          <ol className="mt-4 flex list-none flex-col gap-1.5 text-[12.5px] leading-relaxed text-ink/60">
            <li>1. Open WhatsApp on the phone with {activePairing.phone}.</li>
            <li>2. Go to Linked devices, then Link with phone number.</li>
            <li>3. Enter the code above.</li>
          </ol>

          <p className="mt-2 text-[11.5px] text-ink/40">
            WhatsApp replaces the code every three minutes. Request a new one if it expires.
          </p>
        </div>
      );
    }

    return (
      <form className="mt-4 max-w-[400px]" onSubmit={submitPairing} noValidate>
        <label
          htmlFor="pairing-number"
          className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink/40"
        >
          Bot number
        </label>
        <input
          id="pairing-number"
          inputMode="numeric"
          autoComplete="off"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="919876543210"
          className="mt-1 h-10 w-full rounded-container border border-rule bg-paper px-3 text-[14px] tabular-nums text-ink outline-none placeholder:text-ink/25 focus:border-ink"
        />
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink/40">
          The WhatsApp account that will act as the bot. Use a number different from the owner's.
        </p>

        <Button size="sm" type="submit" className="mt-3" isLoading={isBusy} disabled={isBusy}>
          Generate pairing code
        </Button>

        {pairingError ? <p className="mt-2 text-[12px] text-scarlet-deep">{pairingError}</p> : null}
      </form>
    );
  };

  const renderBody = () => {
    if (view === 'loading') {
      return <p className="text-[12.5px] text-ink/45">Reading WhatsApp status…</p>;
    }

    if (view === 'initializing') {
      return (
        <p className="text-[12.5px] leading-relaxed text-ink/55">
          Starting the WhatsApp client. A QR code appears in a few seconds.
        </p>
      );
    }

    if (view === 'connected') {
      return (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[13px] text-ink">This server is linked to WhatsApp.</p>
            <p className="mt-1 text-[11.5px] text-ink/45">
              {status?.connectedAt
                ? `Connected ${formatDateTime(status.connectedAt)}`
                : 'Connected'}
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={disconnect} isLoading={isBusy} disabled={isBusy}>
            Disconnect
          </Button>
        </div>
      );
    }

    if (view === 'awaiting-qr' || view === 'awaiting-pairing') {
      return (
        <div>
          <div className="flex gap-5 border-b border-rule" role="tablist" aria-label="Connection method">
            {[
              { key: 'qr', label: 'QR code' },
              { key: 'phone', label: 'Phone number' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={method === tab.key}
                onClick={() => selectMethod(tab.key)}
                className={`-mb-px border-b-2 px-0.5 pb-2 text-[12.5px] font-semibold transition-colors ${
                  method === tab.key
                    ? 'border-ink text-ink'
                    : 'border-transparent text-ink/45 hover:text-ink'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {method === 'qr' ? renderQrBody() : renderPairingBody()}
        </div>
      );
    }

    // disconnected or failed
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] text-ink">
            {STATE_MESSAGES[status?.status] ?? 'The WhatsApp connection could not be established.'}
          </p>
          {status?.lastError ? (
            <p className="mt-1 text-[11.5px] leading-relaxed text-scarlet-deep">{status.lastError}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={connect} isLoading={isBusy} disabled={isBusy}>
            Connect WhatsApp
          </Button>
          {view === 'failed' ? (
            <Button size="sm" variant="secondary" onClick={disconnect} isLoading={isBusy} disabled={isBusy}>
              Reset session
            </Button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <Panel className="p-5 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[13px] font-semibold text-ink">WhatsApp</h2>
        <span className="flex items-center gap-2 text-[11.5px]">
          <span className={`size-1.5 rounded-full ${viewMeta.dot}`} aria-hidden="true" />
          <span
            className={`font-semibold ${view === 'failed' ? 'text-scarlet-deep' : 'text-ink'}`}
            aria-live="polite"
          >
            {viewMeta.label}
          </span>
        </span>
      </div>

      {error ? (
        <p
          role="alert"
          className="mt-3 border-l-2 border-scarlet bg-scarlet-soft px-3 py-2 text-[12px] leading-relaxed text-scarlet-deep"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-4">{renderBody()}</div>

      <p className="mt-4 border-t border-rule pt-3 text-[11.5px] leading-relaxed text-ink/40">
        The bot runs on this server. Only the configured owner number can message it, and the session
        is stored on disk, never in the database.
      </p>
    </Panel>
  );
};

export default WhatsAppPanel;
