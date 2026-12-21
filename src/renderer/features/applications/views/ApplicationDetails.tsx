import type { JSX } from 'react';
import type { Application } from '../../../../shared/contracts/application';

interface ApplicationDetailsProps {
  application: Application;
  isDisabled: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function ApplicationDetails({
  application, isDisabled, onEdit, onDelete,
}: ApplicationDetailsProps): JSX.Element {
  const fields = [
    { label: 'Position', value: application.position },
    { label: 'Company', value: application.company },
    { label: 'Status', value: application.status },
    { label: 'Current interview stage', value: application.interviewStage },
    { label: 'Location', value: application.location },
    { label: 'Location category', value: application.locationCategory },
    { label: 'Work mode', value: application.workMode },
    { label: 'Applied date', value: application.appliedDate },
    { label: 'Deadline', value: application.deadline },
    { label: 'Submission route', value: application.submissionRoute },
    { label: 'Application link', value: application.applicationLink },
    { label: 'Company type', value: application.companyType },
    { label: 'Employment type', value: application.employmentType },
    { label: 'Required languages', value: application.requiredLanguages.join(', ') },
    { label: 'Position requirements', value: application.positionRequirement },
    { label: 'Job description', value: application.jobDescription },
  ];

  return (
    <section className="application-details" aria-labelledby="application-details-heading">
      <header className="application-details-heading">
        <h2 id="application-details-heading">Application and role details</h2>
        <div className="application-detail-actions">
          <button type="button" className="secondary" disabled={isDisabled} onClick={onEdit}>
            Edit application
          </button>
          <button type="button" className="danger secondary" disabled={isDisabled} onClick={onDelete}>
            Delete
          </button>
        </div>
      </header>
      <dl className="application-detail-fields">
        {fields.map((field) => (
          <div className="application-detail-row" key={field.label}>
            <dt>{field.label}</dt>
            <dd>{field.value || 'Not specified'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
