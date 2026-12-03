import { useConnection } from '../../context/ConnectionContext';
import { CONNECTION_LABELS, connectionDotColor } from '../../lib/connection';
import { formatDuration, formatTime } from '../../lib/date';
import { BrandMark } from '../brand/BrandMark';
import { ThemeToggle } from '../ui/ThemeToggle';

/**
 * The auth sheet: one flat page, one double-keyline plaque, no cards.
 * The live backend state sits on the header rule because it is real and it
 * decides whether the form can work at all.
 */
const BackendState = () => {
  const { status, request, checkedAt, check } = useConnection();
  const isDisconnected = status === 'disconnected';
  const isChecking = status === 'checking';

  // ml-auto keeps the state on the rule's right edge even when it wraps.
  return (
    <span className="ml-auto flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-[11.5px]">
      <span className={`size-1.5 shrink-0 rounded-full ${connectionDotColor(status)}`} aria-hidden="true" />
      <span
        className={`font-semibold ${isDisconnected ? 'text-scarlet-deep' : 'text-ink'}`}
        aria-live="polite"
      >
        {CONNECTION_LABELS[status]}
      </span>

      {request?.durationMs ? (
        <span className="tabular-nums text-ink/35">{formatDuration(request.durationMs)}</span>
      ) : null}

      {!isDisconnected && checkedAt ? (
        <span className="tabular-nums text-ink/35">{formatTime(checkedAt)}</span>
      ) : null}

      {isDisconnected ? (
        <button
          type="button"
          onClick={check}
          disabled={isChecking}
          className="rounded-full font-semibold text-scarlet underline decoration-scarlet/40 underline-offset-2 hover:decoration-scarlet disabled:text-ink/35"
        >
          Retry
        </button>
      ) : null}
    </span>
  );
};

export const AuthLayout = ({ title, description, children, footer }) => (
  <div className="min-h-screen bg-paper px-4 py-8 sm:px-6 lg:py-12">
    <div className="mx-auto w-full max-w-[520px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <BrandMark />
          <span className="leading-tight">
            <span className="block font-display text-[15px] tracking-[-0.01em] text-ink">Munim AI</span>
            <span className="block text-[11.5px] text-ink/50">WhatsApp voice khata</span>
          </span>
        </div>
        <ThemeToggle />
      </div>

      <div className="mt-10 lg:mt-14">
        <div className="plaque">
          <div className="plaque-inner px-5 pb-6 pt-5 sm:px-7 sm:pb-7">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-ink/15 pb-4">
              <h1 className="font-display text-[26px] leading-none tracking-[-0.02em] text-ink sm:text-[30px]">
                {title}
              </h1>
              <BackendState />
            </div>

            {description ? (
              <p className="mt-3 text-[12.5px] leading-relaxed text-ink/45">{description}</p>
            ) : null}

            <div className="mt-5">{children}</div>
          </div>
        </div>

        {footer ? <div className="mt-4 px-1 text-[13px] text-ink/55">{footer}</div> : null}
      </div>
    </div>
  </div>
);

export default AuthLayout;
