import type { JSX } from 'react';
import { applicationInput, statuses, type Application } from '../../../../shared/contracts/application';
import type { ApplicationStatus } from '../models/applicationPipeline';

interface ApplicationCardProps {
  application: Application;
  isDisabled: boolean;
  isUpdating: boolean;
  onSelect: (application: Application) => void;
  onStatusChange: (id: string, status: ApplicationStatus) => void;
}

export function ApplicationCard({
  application, isDisabled, isUpdating, onSelect, onStatusChange,
}: ApplicationCardProps): JSX.Element {
  const statusId = 'application-status-' + application.id;

  return (
    <article className="application-card" aria-busy={isUpdating}>
      <button
        id={'application-open-' + application.id}
        type="button"
        className="application-open"
        disabled={isDisabled}
        onClick={() => onSelect(application)}
        aria-label={'View ' + application.position + ' at ' + application.company}
      >
        <strong>{application.company}</strong>
        <span>{application.position}</span>
      </button>
      <div className="application-card-meta">
        <span className={'badge status-' + application.status.toLowerCase()}>{application.status}</span>
        <span className="application-deadline">
          {application.deadline ? 'Deadline ' + application.deadline : 'No deadline'}
        </span>
        {application.location && <span>{application.location}</span>}
        {application.workMode && <span>{application.workMode}</span>}
      </div>
      <label className="application-stage-control" htmlFor={statusId}>
        <span>{isUpdating ? 'Saving status…' : 'Status'}</span>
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
    </article>
  );
}
