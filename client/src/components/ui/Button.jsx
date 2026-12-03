import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-ink text-paper hover:bg-ink/85 disabled:bg-disc disabled:text-ink/40',
  secondary:
    'bg-paper text-ink border border-ink/20 hover:border-ink/45 hover:bg-paper-soft disabled:border-rule disabled:text-ink/35 disabled:hover:bg-paper',
  danger: 'bg-scarlet text-white hover:bg-scarlet-deep',
  quiet: 'text-ink/60 hover:bg-paper-soft hover:text-ink',
};

const SIZES = {
  sm: 'h-9 px-4 text-[12.5px]',
  md: 'h-11 px-5 text-[13.5px]',
};

/**
 * One button for the whole app. `as` lets a router <Link> keep the styling.
 */
export const Button = ({
  as: Component = 'button',
  variant = 'primary',
  size = 'md',
  isLoading = false,
  className = '',
  children,
  ...rest
}) => (
  <Component
    className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors duration-150 disabled:cursor-not-allowed ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
    {...(Component === 'button' ? { type: rest.type ?? 'button' } : {})}
    {...rest}
  >
    {isLoading ? <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" /> : null}
    {children}
  </Component>
);

export default Button;
