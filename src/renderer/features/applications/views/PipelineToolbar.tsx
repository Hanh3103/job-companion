import type { JSX } from 'react';
import { statuses, statusFilter, type StatusFilter } from '../../../../shared/contracts/application';
import type { PipelineView } from '../models/applicationPipeline';

interface PipelineToolbarProps {
  filter: StatusFilter;
  view: PipelineView;
  visibleCount: number;
  totalCount: number;
  isDisabled: boolean;
  onFilterChange: (filter: StatusFilter) => void;
  onViewChange: (view: PipelineView) => void;
}

export function PipelineToolbar({
  filter, view, visibleCount, totalCount, isDisabled, onFilterChange, onViewChange,
}: PipelineToolbarProps): JSX.Element {
  return (
    <div className="pipeline-toolbar">
      <label htmlFor="pipeline-status-filter">
        Status
        <select
          id="pipeline-status-filter"
          value={filter}
          disabled={isDisabled}
          onChange={(event) => onFilterChange(statusFilter.parse(event.target.value))}
        >
          {['All', ...statuses].map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
      </label>
      <p className="pipeline-summary">
        {visibleCount} of {totalCount} applications · Deadline ascending, no deadline last
      </p>
      <div className="pipeline-view-switch" role="group" aria-label="Pipeline view">
        <button
          type="button"
          className="secondary"
          aria-pressed={view === 'board'}
          disabled={isDisabled}
          onClick={() => onViewChange('board')}
        >
          Board
        </button>
        <button
          type="button"
          className="secondary"
          aria-pressed={view === 'list'}
          disabled={isDisabled}
          onClick={() => onViewChange('list')}
        >
          List
        </button>
      </div>
    </div>
  );
}
