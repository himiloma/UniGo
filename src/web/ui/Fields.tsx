import { useId, useRef, type InputHTMLAttributes } from 'react';
import { Icon } from './Icon';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'className'> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Inline error under the field (also sets aria-invalid). */
  error?: string | null;
  /** Helper text under the field when there is no error. */
  hint?: string;
}

/** Labelled single-line input, 56px high. All native input props pass through. */
export function TextField({ label, value, onChange, error, hint, id, ...input }: TextFieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const noteId = `${fieldId}-note`;
  return (
    <div className={`ui-field${error ? ' has-error' : ''}`}>
      <label className="ui-field__label" htmlFor={fieldId}>{label}</label>
      <input
        {...input}
        id={fieldId}
        className="ui-field__input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? noteId : undefined}
      />
      {error ? (
        <p className="ui-field__error" id={noteId} role="alert">{error}</p>
      ) : (
        hint && <p className="ui-field__hint" id={noteId}>{hint}</p>
      )}
    </div>
  );
}

export interface SearchFieldProps {
  /** Accessible name; also the placeholder unless `placeholder` is given. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

/** 48px search box with a leading icon and a clear button. Filter as the user types. */
export function SearchField({ label, value, onChange, placeholder = label }: SearchFieldProps) {
  return (
    <div className="ui-search" role="search">
      <Icon name="search" size={22} />
      <input
        type="search"
        className="ui-search__input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        enterKeyHint="search"
      />
      {value && (
        <button type="button" className="ui-search__clear" onClick={() => onChange('')} aria-label="Clear search">
          <Icon name="close" size={18} />
        </button>
      )}
    </div>
  );
}

export interface CodeInputProps {
  /** Digits typed so far (0..length characters). */
  value: string;
  onChange: (value: string) => void;
  /** Called when the last digit is entered. */
  onComplete?: (value: string) => void;
  length?: number;
  label?: string;
  error?: string | null;
  autoFocus?: boolean;
  disabled?: boolean;
}

/**
 * One-time-code entry drawn as boxes. It is a single real <input> (so paste, autofill and the
 * numeric keyboard work) stretched over the boxes that display each digit.
 */
export function CodeInput({ value, onChange, onComplete, length = 6, label = 'Verification code', error, autoFocus, disabled }: CodeInputProps) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const handle = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, length);
    onChange(next);
    if (next.length === length && next !== value) onComplete?.(next);
  };
  return (
    <div className={`ui-code${error ? ' has-error' : ''}`}>
      <label className="visually-hidden" htmlFor={id}>{label}</label>
      <div className="ui-code__wrap">
        <input
          ref={ref}
          id={id}
          className="ui-code__input"
          value={value}
          onChange={(e) => handle(e.target.value)}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          maxLength={length}
          autoFocus={autoFocus}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        <div className="ui-code__boxes" aria-hidden="true">
          {Array.from({ length }, (_, i) => (
            <span key={i} className={`ui-code__box${i === Math.min(value.length, length - 1) ? ' is-current' : ''}`}>
              {value[i] ?? ''}
            </span>
          ))}
        </div>
      </div>
      {error && <p className="ui-field__error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}
