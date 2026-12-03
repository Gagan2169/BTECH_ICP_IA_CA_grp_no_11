import { formatPaise } from '../../lib/money';

/**
 * Money from integer paise. With a `direction`, the sign is shown and the tone
 * states which way the balance moved; without one it is a plain figure.
 */
export const Amount = ({ paise, direction, className = '' }) => {
  const text = formatPaise(paise);

  if (!text) return <span className="tabular-nums text-ink/30">—</span>;

  const tone =
    direction === undefined ? 'text-ink' : direction > 0 ? 'text-credit' : 'text-debit';
  const sign = direction === undefined ? '' : direction > 0 ? '+ ' : '− ';

  return (
    <span className={`whitespace-nowrap tabular-nums ${tone} ${className}`}>
      {sign}
      {text}
    </span>
  );
};

export default Amount;
