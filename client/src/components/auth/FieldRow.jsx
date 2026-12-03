/**
 * A ruled row: label in the left gutter, control on the right, hairline below.
 * There is no input box — the rule is the field, as on a khata page.
 */
export const FieldRow = ({
  id,
  label,
  error,
  hint,
  trailing,
  autoComplete,
  className = '',
  ...inputProps
}) => {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div
      className={`grid gap-1 border-b py-3 transition-colors duration-150 sm:grid-cols-[104px_minmax(0,1fr)] sm:items-baseline sm:gap-4 ${
        error ? 'border-scarlet' : 'border-rule focus-within:border-ink'
      } ${className}`}
    >
      <label
        htmlFor={id}
        className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink/40"
      >
        {label}
      </label>

      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <input
            id={id}
            autoComplete={autoComplete}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy}
            className="h-8 w-full min-w-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink/25"
            {...inputProps}
          />
          {trailing}
        </div>

        {error ? (
          <p id={`${id}-error`} className="mt-1 text-[11.5px] leading-snug text-scarlet-deep">
            {error}
          </p>
        ) : null}

        {!error && hint ? (
          <p id={`${id}-hint`} className="mt-1 text-[11.5px] leading-snug text-ink/40">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
};

export default FieldRow;
