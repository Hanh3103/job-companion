import type { JSX } from 'react';
import type { Interview } from '../../../../shared/contracts/activity';
import { Icon } from '../../../components/ui/Icon';
import type { AutoInterviewStatus, InterviewRound, ManualInterviewStatus } from '../../../../shared/contracts/interviewPrep';
import { interviewRoundNumbers } from '../models/interviewWorkspace';
import { InterviewStatusControl } from './InterviewStatusControl';
import type { InterviewWorkspaceTab, RoundStatusSummary } from '../presenters/useInterviewWorkspacePresenter';

interface InterviewRoundProgressProps {
  statuses: RoundStatusSummary[];
  interviews: Interview[];
  onAppointment: (round: InterviewRound) => void;
  activeRound: InterviewRound;
  progressLoading: boolean;
  progressLoadError: string;
  savingRound: InterviewRound | null;
  pendingProgressRound: InterviewRound | null;
  progressSaveError: string;
  interviewsLoading: boolean;
  interviewsError: string;
  disabled: boolean;
  onSelectRound: (round: InterviewRound) => void;
  onOpenWorkspace: (round: InterviewRound, tab: InterviewWorkspaceTab) => void;
  onStatusChange: (round: InterviewRound, value: string) => void;
  onRetryProgress: () => void;
  onReloadProgress: () => void;
  onRetryInterviews: () => void;
}

function needsAutoRefresh(status: RoundStatusSummary): boolean {
  return status.override === null;
}

export function InterviewRoundProgress({
  statuses,
  interviews,
  onAppointment,
  activeRound,
  progressLoading,
  progressLoadError,
  savingRound,
  pendingProgressRound,
  progressSaveError,
  interviewsLoading,
  interviewsError,
  disabled,
  onSelectRound,
  onOpenWorkspace,
  onStatusChange,
  onRetryProgress,
  onReloadProgress,
  onRetryInterviews,
}: InterviewRoundProgressProps): JSX.Element {
  const progressUnavailable = progressLoading || Boolean(progressLoadError);

  return (
    <section className="interview-surface" aria-labelledby="interview-progress-heading">
      <header className="interview-section-heading">
        <div>
          <h2 id="interview-progress-heading"><Icon name="pipeline" size={20} />Application progress</h2>
          <p>Track per-round interview status, mock prep, and notes.</p>
        </div>
      </header>

      {progressLoading && <p role="status">Loading interview progress…</p>}
      {interviewsLoading && !progressLoading && <p role="status">Refreshing saved interviews…</p>}
      {interviewsError && (
        <div className="alert" role="alert">
          <p>{interviewsError}</p>
          <button type="button" className="secondary" disabled={disabled} onClick={onRetryInterviews}>
            Retry loading interviews
          </button>
        </div>
      )}
      {progressLoadError && (
        <div className="alert" role="alert">
          <p>{progressLoadError}</p>
          <button type="button" className="secondary" disabled={disabled} onClick={() => void onRetryProgress()}>
            Retry loading statuses
          </button>
        </div>
      )}
      {progressSaveError && (
        <div className="alert" role="alert">
          <p>{progressSaveError}</p>
          <div className="interview-actions">
            <button
              type="button"
              disabled={disabled || pendingProgressRound === null}
              onClick={onRetryProgress}
            >
              Retry status save
            </button>
            <button
              type="button"
              className="secondary"
              disabled={disabled}
              onClick={onReloadProgress}
            >
              Reload saved statuses
            </button>
          </div>
        </div>
      )}

      <div className="interview-round-list">
        {statuses.map((status, index) => {
          const round = status.round;
          const isActive = round === activeRound;
          const appointment = roundAppointment(interviews, round);
          const statusDisabled = disabled
            || (pendingProgressRound !== null && pendingProgressRound !== round);
          return (
            <article
              key={round}
              className={'interview-round-row' + (isActive ? ' is-active' : '')}
              aria-label={round + ' interview round'}
            >
              <div className="interview-round-heading">
                <button
                  type="button"
                  className={'interview-round-button' + (isActive ? ' is-current' : '')}
                  aria-pressed={isActive}
                  disabled={disabled}
                  onClick={() => onSelectRound(round)}
                >
                  <span className="interview-round-number">{interviewRoundNumbers[round] ?? index + 1}</span>
                  <strong>{round}</strong>
                </button>
                {isActive && <span className="interview-active-badge">Active</span>}
              </div>

              <p className="interview-appointment-summary"><Icon name="calendar" size={16} />{interviewsLoading ? 'Loading appointment…' : interviewsError ? 'Appointment unavailable' : appointment ? appointment.localDate + ' · ' + appointment.localTime + ' ' + appointment.timeZone + (appointment.location ? ' · ' + appointment.location : '') : 'No appointment scheduled'}</p>
              <div className="interview-round-status">
                <InterviewStatusControl
                  round={round}
                  override={status.override}
                  auto={status.auto}
                  progressLoading={progressLoading}
                  progressUnavailable={progressUnavailable}
                  interviewsLoading={interviewsLoading}
                  disabled={statusDisabled}
                  onChange={(value) => onStatusChange(round, value)}
                />
                {savingRound === round && <span role="status">Saving…</span>}
                {status.override === null && progressUnavailable && !progressLoading && (
                  <span className="interview-round-note">Status unavailable</span>
                )}
                {needsAutoRefresh(status) && interviewsError && (
                  <span className="interview-round-note">Auto unavailable</span>
                )}
              </div>

              <div className="interview-round-actions">
                <button type="button" className="secondary" disabled={disabled || interviewsLoading || Boolean(interviewsError)} onClick={() => onAppointment(round)}>{appointment ? 'Edit appointment' : 'Add appointment'}</button>
                <button
                  type="button"
                  className="secondary"
                  disabled={disabled}
                  onClick={() => onOpenWorkspace(round, 'mock')}
                >
                  <Icon name="edit" size={16} />Mock interview
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={disabled}
                  onClick={() => onOpenWorkspace(round, 'notes')}
                >
                  <Icon name="file" size={16} />Prepare notes
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function roundAppointment(interviews: Interview[], round: InterviewRound, now = new Date().toISOString()): Interview | null {
  const scheduled = interviews.filter(item => item.round === round && item.status === 'scheduled').slice().sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return scheduled.find(item => item.startsAt >= now) ?? scheduled[scheduled.length - 1] ?? null;
}
