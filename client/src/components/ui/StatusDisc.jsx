import { Check, Loader2, Minus, X } from 'lucide-react';

const TONES = {
  success: 'bg-ink text-paper',
  error: 'bg-scarlet text-white',
  unknown: 'bg-disc text-ink/40 ring-1 ring-inset ring-rule',
  pending: 'bg-paper text-ink ring-1 ring-inset ring-ink/25',
};

const ICONS = {
  success: Check,
  error: X,
  unknown: Minus,
  pending: Loader2,
};

const SIZES = {
  sm: { disc: 'size-6', icon: 'size-3.5' },
  md: { disc: 'size-8', icon: 'size-4' },
  lg: { disc: 'size-11', icon: 'size-5' },
};

/**
 * Round punched state mark. Decorative only: the state is always written next
 * to it in text, so screen readers get the real value.
 */
export const StatusDisc = ({ tone = 'unknown', size = 'md' }) => {
  const Icon = ICONS[tone] ?? Minus;

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full ${TONES[tone] ?? TONES.unknown} ${SIZES[size].disc}`}
    >
      <Icon
        className={`${SIZES[size].icon} ${tone === 'pending' ? 'animate-spin' : ''}`}
        strokeWidth={tone === 'success' ? 2.75 : 2.2}
      />
    </span>
  );
};

export default StatusDisc;
