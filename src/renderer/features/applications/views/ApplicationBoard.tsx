import { useRef, useState, type DragEvent, type JSX } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import type { ApplicationStatus, PipelineColumn } from '../models/applicationPipeline';
import { ApplicationCard } from './ApplicationCard';

interface ApplicationBoardProps {
  columns: PipelineColumn[];
  isDisabled: boolean;
  updatingApplicationId: string | null;
  selectedApplicationId?: string | null;
  onSelect: (application: Application) => void;
  onStatusChange: (id: string, status: ApplicationStatus) => void;
}

export function ApplicationBoard({
  columns, isDisabled, updatingApplicationId, selectedApplicationId, onSelect, onStatusChange,
}: ApplicationBoardProps): JSX.Element {
  const canDrag = !isDisabled && columns.length > 1;
  const draggedId = useRef<string | null>(null);
  const [dropTarget, setDropTarget] = useState<ApplicationStatus | null>(null);
  const total = columns.reduce((count, column) => count + column.applications.length, 0);

  function endDrag(): void {
    draggedId.current = null;
    setDropTarget(null);
  }

  function startDrag(event: DragEvent<HTMLElement>, id: string): void {
    if (!canDrag || (event.target instanceof Element && event.target.closest('details'))) {
      event.preventDefault();
      return;
    }
    draggedId.current = id;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('application/x-job-companion-application', id);
  }

  function drop(event: DragEvent<HTMLElement>, status: ApplicationStatus): void {
    event.preventDefault();
    const id = draggedId.current;
    const application = columns.flatMap((column) => column.applications).find((record) => record.id === id);
    endDrag();
    if (!isDisabled && application && application.status !== status) onStatusChange(application.id, status);
  }

  return (
    <section className="pipeline-board-section" aria-labelledby="pipeline-board-heading">
      <header className="pipeline-board-heading">
        <h2 id="pipeline-board-heading">Pipeline stages</h2>
        <p>
          {columns.length > 1 ? 'Drag cards to move stages. ' : 'Use Move to choose another stage. '}
          Double-click a card for details, or use its title. The Move menu also works with keyboard or touch.
        </p>
        <span>{total} {total === 1 ? 'application' : 'applications'}</span>
      </header>
      <div
        className={'pipeline-board' + (columns.length === 1 ? ' is-filtered' : '')}
        aria-label="Application stages"
        tabIndex={0}
      >
        {columns.map((column) => (
          <section
            key={column.status}
            className={'pipeline-column' + (dropTarget === column.status ? ' is-drop-target' : '')}
            aria-labelledby={'stage-heading-' + column.status}
            onDragOver={(event) => {
              if (!canDrag || !draggedId.current) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'move';
              setDropTarget(column.status);
            }}
            onDragLeave={(event) => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
                setDropTarget(null);
              }
            }}
            onDrop={(event) => drop(event, column.status)}
          >
            <header className="pipeline-column-heading">
              <h2 id={'stage-heading-' + column.status} className={'pipeline-stage-label status-' + column.status.toLowerCase()}>
                {column.status}
              </h2>
              <span className="count" aria-label={column.applications.length + ' applications'}>
                {column.applications.length}
              </span>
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
                      isSelected={selectedApplicationId === application.id}
                      isDraggable={canDrag}
                      onDragStart={(event) => startDrag(event, application.id)}
                      onDragEnd={endDrag}
                      onSelect={onSelect}
                      onStatusChange={onStatusChange}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </section>
  );
}
