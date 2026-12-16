import type { JSX } from 'react';
interface SelectFieldProps {
  name: string;
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  optional?: boolean;
  disabled?: boolean;
  error?: string;
}

export function SelectField({
  name, label, value, options, onChange, optional = true, disabled = false, error,
}: SelectFieldProps): JSX.Element {
  return (
    <label htmlFor={name}>
      {label}
      <select
        id={name}
        value={value}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? name + '-error' : undefined}
        onChange={(event) => onChange(event.target.value)}
      >
        {optional && <option value="">Not specified</option>}
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
      {error && <span id={name + '-error'} className="field-error">{error}</span>}
    </label>
  );
}
