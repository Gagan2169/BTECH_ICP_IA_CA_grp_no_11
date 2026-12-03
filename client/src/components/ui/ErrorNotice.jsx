/** Bounded failure surface. Scarlet only here, with a retry when it can help. */
export const ErrorNotice = ({ message, onRetry, retryLabel = 'Retry', className = '' }) => (
  <div
    role="alert"
    className={`flex flex-wrap items-center justify-between gap-3 border border-scarlet/30 bg-scarlet-soft px-4 py-3 ${className}`}
  >
    <p className="min-w-0 text-[12.5px] leading-relaxed text-scarlet-deep">{message}</p>
    {onRetry ? (
      <button
        type="button"
        onClick={onRetry}
        className="shrink-0 text-[12px] font-semibold text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
      >
        {retryLabel}
      </button>
    ) : null}
  </div>
);

export default ErrorNotice;
