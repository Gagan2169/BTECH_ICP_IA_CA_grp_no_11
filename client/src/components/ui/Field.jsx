import { useId } from 'react';

const INPUT_CLASS =
  'h-10 w-full rounded-container border border-rule bg-paper px-3 text-[13.5px] text-ink outline-hidden transition-colors placeholder:text-ink/30 focus:border-ink';

const TEXTAREA_CLASS =
  'w-full rounded-container border border-rule bg-paper px-3 py-2 text-[13.5px] leading-relaxed text-ink outline-hidden transition-colors placeholder:text-ink/30 focus:border-ink';

export const Field = ({ label, htmlFor, hint, error, required, children }) => (
  <div>
    <label
      htmlFor={htmlFor}
      className="mb-1 flex items-baseline gap-1 text-[11.5px] font-semibold text-ink/60"
    >
      {label}
      {required ? (
        <span className="text-ink/35" aria-hidden="true">
          *
        </span>
      ) : null}
    </label>
    {children}
    {error ? (
      <p className="mt-1 text-[11.5px] leading-relaxed text-scarlet-deep" role="alert">
        {error}
      </p>
    ) : hint ? (
      <p className="mt-1 text-[11.5px] leading-relaxed text-ink/40">{hint}</p>
    ) : null}
  </div>
);

export const TextInput = ({ id, className = '', ...rest }) => {
  const generated = useId();
  return <input id={id ?? generated} className={`${INPUT_CLASS} ${className}`} {...rest} />;
};

export const TextArea = ({ id, className = '', rows = 3, ...rest }) => {
  const generated = useId();
  return <textarea id={id ?? generated} rows={rows} className={`${TEXTAREA_CLASS} ${className}`} {...rest} />;
};

export const SelectInput = ({ id, className = '', children, ...rest }) => {
  const generated = useId();
  return (
    <select id={id ?? generated} className={`${INPUT_CLASS} pr-8 ${className}`} {...rest}>
      {children}
    </select>
  );
};

/** Money field with a rupee affix. Value is a string of rupees. */
export const AmountInput = ({ id, value, onChange, invalid = false, ...rest }) => {
  const generated = useId();
  return (
    <div className="relative">
      <span
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[13.5px] text-ink/40"
        aria-hidden="true"
      >
        ₹
      </span>
      <input
        id={id ?? generated}
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${INPUT_CLASS} pl-7 tabular-nums ${invalid ? 'border-scarlet' : ''}`}
        {...rest}
      />
    </div>
  );
};

export default Field;
