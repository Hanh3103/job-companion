import type { JSX } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import type { ApplicationStatus } from '../models/applicationPipeline';
import { ApplicationCard } from './ApplicationCard';

interface ApplicationListProps {
  applications: Application[];
  isDisabled: boolean;
  updatingApplicationId: string | null;
  onSelect: (application: Application) => void;
  onStatusChange: (id: string, status: ApplicationStatus) => void;
}

export function ApplicationList({
  applications, isDisabled, updatingApplicationId, onSelect, onStatusChange,
}: ApplicationListProps): JSX.Element {
  return (
    <ul className="pipeline-list" aria-label="Applications ordered by deadline">
      {applications.map((application) => (
        <li key={application.id}>
          <ApplicationCard
            application={application}
            isDisabled={isDisabled}
            isUpdating={updatingApplicationId === application.id}
            onSelect={onSelect}
            onStatusChange={onStatusChange}
          />
        </li>
      ))}
    </ul>
  );
}
