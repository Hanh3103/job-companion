import type { JSX } from 'react';
import {
  manualInterviewStatuses,
  type AutoInterviewStatus,
  type InterviewRound,
  type ManualInterviewStatus,
} from '../../../../shared/contracts/interviewPrep';
import type { InterviewStatusTone } from '../models/interviewWorkspace';
import { interviewStatusTone } from '../models/interviewWorkspace';

interface InterviewStatusControlProps {
  round: InterviewRound;
  override: ManualInterviewStatus | null;
  auto: AutoInterviewStatus | null;
  progressLoading: boolean;
  progressUnavailable: boolean;
  interviewsLoading: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
}

export function InterviewStatusControl({
  round,
  override,
  auto,
  progressLoading,
  progressUnavailable,
  interviewsLoading,
  disabled,
  onChange,
}: InterviewStatusControlProps): JSX.Element {
  const autoLabel = auto ?? (interviewsLoading ? 'Loading…' : 'Unavailable');
  const unavailable = progressUnavailable;
  const value = unavailable ? '__unavailable' : override ?? '__auto';
  const displayed = unavailable ? '' : override ?? auto ?? '';
  const tone = unavailable || !displayed ? 'neutral' : interviewStatusTone(displayed);

  return (
    <label className="interview-status-control" htmlFor={'interview-status-' + round}>
      <span>Status</span>
      <select
        id={'interview-status-' + round}
        aria-label={round + ' status'}
        className={'interview-status-select status-' + tone}
        disabled={disabled || unavailable}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {unavailable && (
          <option value="__unavailable">{progressLoading ? 'Loading…' : 'Unavailable'}</option>
        )}
        <option value="__auto">Auto: {autoLabel}</option>
        {manualInterviewStatuses.map((status) => (
          <option key={status} value={status}>{status}</option>
        ))}
      </select>
    </label>
  );
}
