import type { JSX } from 'react';
import { resumeStatusOptions, type ResumeStep } from '../../../../shared/contracts/resumeProgress';

export function resumeStatusTone(status: string): string {
  if (['Selected', 'Uploaded', 'Passed'].includes(status)) return 'positive';
  if (status === 'Failed') return 'negative';
  if (['Assessed', 'Applied'].includes(status)) return 'caution';
  if (status === 'In progress') return 'info';
  return 'neutral';
}

const stepLabels = {
  master: 'Master resume',
  fit: 'Fit assessment',
  tailored: 'Tailored resume',
  apply: 'Apply resume',
} as const;

interface ResumeStatusControlProps {
  step: ResumeStep;
  value: string;
  automaticValue: string;
  automatic?: boolean;
  disabled: boolean;
  loading?: boolean;
  unavailable?: boolean;
  onChange: (value: string) => void;
}

export function ResumeStatusControl({
  step,
  value,
  automaticValue,
  automatic = false,
  disabled,
  loading = false,
  unavailable = false,
  onChange,
}: ResumeStatusControlProps): JSX.Element {
  const isStatusUnavailable = loading || unavailable;
  const selectedValue = isStatusUnavailable
    ? '__unavailable'
    : automatic
      ? '__workflow'
      : value;
  const tone = resumeStatusTone(isStatusUnavailable ? '' : value);

  return (
    <label className="resume-status-control" htmlFor={'resume-step-status-' + step}>
      <span>Status</span>
      <select
        id={'resume-step-status-' + step}
        aria-label={stepLabels[step] + ' status'}
        className={'resume-status-select status-' + tone}
        disabled={disabled || isStatusUnavailable}
        value={selectedValue}
        onChange={(event) => onChange(event.target.value)}
      >
        {isStatusUnavailable && (
          <option value="__unavailable">{loading ? 'Loading…' : 'Unavailable'}</option>
        )}
        <option value="__workflow">Auto: {automaticValue}</option>
        {resumeStatusOptions[step].map((status) => (
          <option key={status} value={status}>
            {status}
          </option>
        ))}
      </select>
    </label>
  );
}
