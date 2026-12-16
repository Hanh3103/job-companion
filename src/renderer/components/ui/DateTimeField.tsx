import type { JSX } from 'react';

interface DateTimeFieldProps {
  name: string;
  label: string;
  type: 'date' | 'time';
  value: string;
  required?: boolean;
  error?: string;
  onChange: (value: string) => void;
}

export function DateTimeField({
  name, label, type, value, required = false, error, onChange,
}: DateTimeFieldProps): JSX.Element {
  return (
    <label htmlFor={name}>
      {label}{required && ' *'}
      <input
        id={name} type={type} value={value} required={required}
        aria-invalid={Boolean(error)} aria-describedby={error ? name + '-error' : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error && <span className="field-error" id={name + '-error'}>{error}</span>}
    </label>
  );
}
