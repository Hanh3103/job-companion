import type { JSX } from 'react';
import { resumeStatusOptions, type ResumeStep } from '../../../../shared/contracts/resumeProgress';
export function resumeStatusTone(status: string): string {
  if (['Selected', 'Uploaded', 'Passed'].includes(status)) return 'positive';
  if (status === 'Failed') return 'negative';
  if (['Assessed', 'Applied'].includes(status)) return 'caution';
  if (status === 'In progress') return 'info';
  return 'neutral';
}
const stepLabels = { master: 'Master resume', fit: 'Fit assessment', tailored: 'Tailored resume', apply: 'Apply resume' } as const;
export function ResumeStatusControl({ step, value, automaticValue, automatic = false, disabled, loading = false, unavailable = false, onChange }: {
  step: ResumeStep; value: string; automaticValue: string; automatic?: boolean; disabled: boolean; loading?: boolean; unavailable?: boolean; onChange: (value: string) => void;
}): JSX.Element {
  return <label className="resume-status-control" htmlFor={'resume-step-status-' + step}>
    <span>Status</span>
    <select id={'resume-step-status-' + step} aria-label={stepLabels[step] + ' status'}
      className={'resume-status-select status-' + resumeStatusTone(loading || unavailable ? '' : value)}
      disabled={disabled || loading || unavailable} value={loading || unavailable ? '__unavailable' : automatic ? '__workflow' : value}
      onChange={event => onChange(event.target.value)}>
      {(loading || unavailable) && <option value="__unavailable">{loading ? 'Loading…' : 'Unavailable'}</option>}
      <option value="__workflow">Auto: {automaticValue}</option>
      {resumeStatusOptions[step].map(status => <option key={status} value={status}>{status}</option>)}
    </select>
  </label>;
}
