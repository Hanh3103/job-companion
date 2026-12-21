import type { DragEvent, JSX } from 'react';
import { applicationInput, interviewStages, statuses, type Application } from '../../../../shared/contracts/application';
import type { ApplicationStatus } from '../models/applicationPipeline';

interface ApplicationCardProps {
  application: Application;
  isDisabled: boolean;
  isUpdating: boolean;
  isSelected?: boolean;
  isDraggable?: boolean;
  onDragStart?: (event: DragEvent<HTMLElement>) => void;
  onDragEnd?: () => void;
  onSelect: (application: Application) => void;
  onStatusChange: (id: string, status: ApplicationStatus) => void;
}

export function ApplicationCard({
  application, isDisabled, isUpdating, isSelected = false, isDraggable = false,
  onDragStart, onDragEnd, onSelect, onStatusChange,
}: ApplicationCardProps): JSX.Element {
  const statusId = 'application-status-' + application.id;
  const deadline = application.deadline ? new Date(application.deadline + 'T00:00:00.000Z')
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';

  return (
    <article
      className={'application-card' + (isSelected ? ' is-selected' : '')}
      aria-busy={isUpdating}
      draggable={isDraggable && !isDisabled}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDoubleClick={(event) => {
        if (isDisabled || (event.target instanceof Element
          && event.target.closest('button,select,input,summary,details,label'))) return;
        onSelect(application);
      }}
    >
      <div className="application-card-heading">
        <button
          id={'application-open-' + application.id}
          type="button"
          className="application-open"
          disabled={isDisabled}
          onClick={() => onSelect(application)}
          aria-label={'View ' + application.position + ' at ' + application.company}
        >
          <strong>{application.position}</strong>
          <span>{application.company}</span>
        </button>
        {application.status === 'Interview' && (
          <div className="interview-stage-badges" aria-label="Interview stages">
            {interviewStages.map((stage) => (
              <span
                key={stage}
                className={'interview-stage-badge' + (application.interviewStage === stage ? ' is-current' : '')}
                aria-current={application.interviewStage === stage ? 'step' : undefined}
              >
                {stage}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="application-card-meta">
        {deadline
          ? <time className="application-deadline" dateTime={application.deadline}>{deadline}</time>
          : <span className="application-deadline">No deadline</span>}
      </div>
      <details className="application-move-menu">
        <summary
          aria-disabled={isDisabled}
          onClick={(event) => { if (isDisabled) event.preventDefault(); }}
        >
          {isUpdating ? 'Saving status…' : 'Move'}
        </summary>
        <label className="application-stage-control" htmlFor={statusId}>
          <span>Stage</span>
          <select
            id={statusId}
            value={application.status}
            disabled={isDisabled}
            aria-label={'Status for ' + application.position + ' at ' + application.company}
            onChange={(event) => onStatusChange(
              application.id,
              applicationInput.shape.status.parse(event.target.value),
            )}
          >
            {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
      </details>
    </article>
  );
}
