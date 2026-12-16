import type { JSX } from 'react';
import { statuses, statusFilter, type Application, type StatusFilter } from '../../../../shared/contracts/application';

interface ApplicationListProps {
  applications: Application[];
  filter: StatusFilter;
  selectedId?: string;
  isDisabled: boolean;
  isLoading: boolean;
  error: string;
  onFilterChange: (filter: StatusFilter) => void;
  onSelect: (application: Application) => void;
  onRetry: () => void;
}

export function ApplicationList({
  applications, filter, selectedId, isDisabled, isLoading, error,
  onFilterChange, onSelect, onRetry,
}: ApplicationListProps): JSX.Element {
  const emptyMessage = filter === 'All'
    ? 'No applications yet. Add your first application.'
    : 'No applications match this status.';

  return (
    <aside aria-label="Applications">
      <div className="filter">
        <label htmlFor="statusFilter">Status</label>
        <select
          id="statusFilter"
          value={filter}
          disabled={isDisabled || isLoading || Boolean(error)}
          onChange={(event) => onFilterChange(statusFilter.parse(event.target.value))}
        >
          {['All', ...statuses].map((status) => <option key={status}>{status}</option>)}
        </select>
      </div>
      <p className="sort-hint">Deadline ascending · No deadline last</p>
      {isLoading && <p role="status">Loading applications…</p>}
      {error && (
        <div role="alert" className="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry} disabled={isLoading}>Retry loading</button>
        </div>
      )}
      {!isLoading && !error && applications.length === 0 && (
        <p className="empty">{emptyMessage}</p>
      )}
      {!isLoading && !error && (
        <div className="applications">
          {applications.map((application) => (
            <button
              key={application.id}
              type="button"
              className={'record' + (selectedId === application.id ? ' selected' : '')}
              aria-pressed={selectedId === application.id}
              disabled={isDisabled}
              onClick={() => onSelect(application)}
            >
              <strong>{application.position}</strong>
              <span>{application.company}</span>
              <span className="row-meta">
                <span className={'badge status-' + application.status.toLowerCase()}>{application.status}</span>
                <span>{application.deadline || 'No deadline'}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
