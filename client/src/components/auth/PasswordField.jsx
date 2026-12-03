import { useState } from 'react';
import { FieldRow } from './FieldRow';

/**
 * Password row with an inline Show/Hide word at the end of the rule — no eye
 * icon, and the button reports its own state to screen readers.
 */
export const PasswordField = ({ id, label, hint, error, ...inputProps }) => {
  const [isVisible, setVisible] = useState(false);

  return (
    <FieldRow
      id={id}
      label={label}
      error={error}
      hint={hint}
      autoComplete={inputProps.autoComplete}
      type={isVisible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((visible) => !visible)}
          aria-pressed={isVisible}
          aria-controls={id}
          className="shrink-0 rounded-sm px-1 py-1 text-[11.5px] font-semibold text-ink/45 transition-colors hover:text-ink"
        >
          {isVisible ? 'Hide' : 'Show'}
        </button>
      }
      {...inputProps}
    />
  );
};

export default PasswordField;
