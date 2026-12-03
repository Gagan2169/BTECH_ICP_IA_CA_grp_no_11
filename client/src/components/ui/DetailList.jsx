import { UNAVAILABLE } from '../../lib/currency';

/**
 * Label/value rows shared by the request drawer and Settings. Values are
 * strings or nodes; nothing is invented when a value is missing.
 *
 * `stacked` puts a long value (URLs, connection strings) on its own line so it
 * never breaks mid-word against a fixed label column.
 */
export const DetailList = ({ items }) => (
  <dl className="divide-y divide-rule">
    {items.map(({ label, value, hint, mono = false, tone, stacked = false }) => (
      <div
        key={label}
        className={
          stacked
            ? 'py-3 first:pt-0 last:pb-0'
            : 'grid grid-cols-[112px_minmax(0,1fr)] items-baseline gap-3 py-3 first:pt-0 last:pb-0'
        }
      >
        <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink/40">{label}</dt>
        <dd
          className={`text-[13px] leading-snug ${stacked ? 'mt-1' : ''} ${
            mono ? 'font-mono text-[12px]' : ''
          } ${tone === 'error' ? 'text-scarlet-deep' : 'text-ink'}`}
        >
          {value ?? UNAVAILABLE}
          {hint ? <span className="mt-0.5 block text-[11.5px] text-ink/45">{hint}</span> : null}
        </dd>
      </div>
    ))}
  </dl>
);

export default DetailList;
