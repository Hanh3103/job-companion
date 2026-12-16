import type { JSX } from 'react';
interface TextFieldProps {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength: number;
  required?: boolean;
  multiline?: boolean;
  fullWidth?: boolean;
  disabled?: boolean;
  error?: string;
}

export function TextField({
  name, label, value, onChange, maxLength, required = false,
  multiline = false, fullWidth = false, disabled = false, error,
}: TextFieldProps): JSX.Element {
  const inputProps = {
    id: name,
    value,
    maxLength,
    required,
    disabled,
    'aria-invalid': Boolean(error),
    'aria-describedby': error ? name + '-error' : undefined,
  };

  return (
    <label className={multiline || fullWidth ? 'full' : undefined} htmlFor={name}>
      {label}{required && ' *'}
      {multiline ? (
        <textarea {...inputProps} rows={4} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input {...inputProps} type="text" onChange={(event) => onChange(event.target.value)} />
      )}
      {error && <span id={name + '-error'} className="field-error">{error}</span>}
    </label>
  );
}
