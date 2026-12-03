import { UNAVAILABLE } from '../../lib/currency';
import { EmptyWell } from './EmptyWell';

/**
 * Reserved ledger table. Columns are fixed now so later screens can drop real
 * rows in without redesigning the page; the empty body states the fact.
 */
export const LedgerTable = ({ caption, columns, rows = [], emptyLabel, emptyHint, minHeight }) => (
  <div className="overflow-x-auto">
    <table className="w-full min-w-[520px] border-collapse text-left">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="bg-paper-soft">
          {columns.map((column) => (
            <th
              key={column.key}
              scope="col"
              className={`border-b border-rule px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.07em] text-ink/45 ${
                column.align === 'right' ? 'text-right' : ''
              } ${column.className ?? ''}`}
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={columns.length} className="p-0 align-top">
              <EmptyWell label={emptyLabel} hint={emptyHint} minHeight={minHeight} />
            </td>
          </tr>
        ) : (
          rows
        )}
      </tbody>
    </table>
  </div>
);

export const UnavailableAmount = () => (
  <span className="tabular-nums text-ink/30">{UNAVAILABLE}</span>
);

export default LedgerTable;
