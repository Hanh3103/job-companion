import type { JSX } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import type { ApplicationStatus, PipelineColumn } from '../models/applicationPipeline';
import { ApplicationCard } from './ApplicationCard';

interface ApplicationBoardProps {
  columns: PipelineColumn[];
  isDisabled: boolean;
  updatingApplicationId: string | null;
  onSelect: (application: Application) => void;
  onStatusChange: (id: string, status: ApplicationStatus) => void;
}

export function ApplicationBoard({
  columns, isDisabled, updatingApplicationId, onSelect, onStatusChange,
}: ApplicationBoardProps): JSX.Element {
  return (
    <section
      className="pipeline-board"
      aria-label="Application stages, scroll horizontally to see more stages"
      tabIndex={0}
    >
      {columns.map((column) => (
        <section
          key={column.status}
          className="pipeline-column"
          aria-labelledby={'stage-heading-' + column.status}
        >
          <header className="pipeline-column-heading">
            <div className="pipeline-column-title">
              <span className={'stage-dot status-dot-' + column.status.toLowerCase()} aria-hidden="true" />
              <h2 id={'stage-heading-' + column.status}>{column.status}</h2>
              <span className="count" aria-label={column.applications.length + ' applications'}>
                {column.applications.length}
              </span>
            </div>
          </header>
          {column.applications.length === 0 ? (
            <p className="pipeline-column-empty">No applications</p>
          ) : (
            <ul className="pipeline-cards">
              {column.applications.map((application) => (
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
          )}
        </section>
      ))}
    </section>
  );
}
