import type { JSX } from 'react';
import {
  languageOptions,
  locationCategories,
  statuses,
  statusFilter,
  workModes,
  type StatusFilter,
} from '../../../../shared/contracts/application';
import type {
  LanguageFilter,
  LocationCategoryFilter,
  PipelineQuery,
  PipelineSort,
  PipelineView,
  WorkModeFilter,
} from '../models/applicationPipeline';

interface PipelineToolbarProps {
  query: PipelineQuery;
  view: PipelineView;
  visibleCount: number;
  totalCount: number;
  hasActiveFilters: boolean;
  isDisabled: boolean;
  onSearchChange: (search: string) => void;
  onStatusChange: (filter: StatusFilter) => void;
  onWorkModeChange: (workMode: WorkModeFilter) => void;
  onLocationCategoryChange: (locationCategory: LocationCategoryFilter) => void;
  onLanguageChange: (language: LanguageFilter) => void;
  onSortChange: (sort: PipelineSort) => void;
  onClearFilters: () => void;
  onViewChange: (view: PipelineView) => void;
}

const sortLabels: Record<PipelineSort, string> = {
  'deadline-asc': 'Deadline (earliest first)',
  'updated-desc': 'Recently updated',
  'applied-desc': 'Applied date (newest first)',
  'company-asc': 'Company (A–Z)',
};

export function PipelineToolbar({
  query,
  view,
  visibleCount,
  totalCount,
  hasActiveFilters,
  isDisabled,
  onSearchChange,
  onStatusChange,
  onWorkModeChange,
  onLocationCategoryChange,
  onLanguageChange,
  onSortChange,
  onClearFilters,
  onViewChange,
}: PipelineToolbarProps): JSX.Element {
  const isAllChip = !hasActiveFilters;
  const isRemoteChip = query.workMode === 'Remote' && query.status === 'All' && query.locationCategory === 'All' && query.language === 'All';
  const isInterviewChip = query.status === 'Interviewing' && query.workMode === 'All' && query.locationCategory === 'All' && query.language === 'All';
  const isOfferChip = query.status === 'Offer' && query.workMode === 'All' && query.locationCategory === 'All' && query.language === 'All';

  return (
    <div className="pipeline-toolbar">
      <div className="pipeline-toolbar-search-row">
        <label className="pipeline-search" htmlFor="pipeline-search">
          <span className="sr-only">Search applications</span>
          <svg className="pipeline-search-icon" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="7" cy="7" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <path d="M10.5 10.5 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            id="pipeline-search"
            type="search"
            value={query.search}
            disabled={isDisabled}
            placeholder="Search companies, positions, or locations"
            onChange={(event) => onSearchChange(event.target.value)}
          />
        </label>
      </div>

      <div className="pipeline-toolbar-chips-row">
        <div className="pipeline-chips" role="group" aria-label="Quick filters">
          <button
            type="button"
            className={isAllChip ? 'pipeline-chip active' : 'secondary pipeline-chip'}
            disabled={isDisabled}
            onClick={onClearFilters}
          >
            All Applications
          </button>
          <button
            type="button"
            className={isRemoteChip ? 'pipeline-chip active' : 'secondary pipeline-chip'}
            disabled={isDisabled}
            onClick={() => {
              onClearFilters();
              if (!isRemoteChip) onWorkModeChange('Remote');
            }}
          >
            Remote Only
          </button>
          <button
            type="button"
            className={isInterviewChip ? 'pipeline-chip active' : 'secondary pipeline-chip'}
            disabled={isDisabled}
            onClick={() => {
              onClearFilters();
              if (!isInterviewChip) onStatusChange('Interviewing');
            }}
          >
            Active Interviews
          </button>
          <button
            type="button"
            className={isOfferChip ? 'pipeline-chip active' : 'secondary pipeline-chip'}
            disabled={isDisabled}
            onClick={() => {
              onClearFilters();
              if (!isOfferChip) onStatusChange('Offer');
            }}
          >
            Offers
          </button>
        </div>

        <label className="pipeline-sort-control" htmlFor="pipeline-sort">
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M5 3v10M5 3 3 5M5 3l2 2M11 13V3M11 13l-2-2M11 13l2-2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="sr-only">Sort</span>
          <select
            id="pipeline-sort"
            value={query.sort}
            disabled={isDisabled}
            onChange={(event) => onSortChange(event.target.value as PipelineSort)}
          >
            {(Object.keys(sortLabels) as PipelineSort[]).map((sortKey) => (
              <option key={sortKey} value={sortKey}>{sortLabels[sortKey]}</option>
            ))}
          </select>
        </label>
      </div>

      <div className="pipeline-toolbar-filters-row">
        <div className="pipeline-filter-selects">
            <label htmlFor="pipeline-status-filter">
              <span className="sr-only">Status</span>
              <select
                id="pipeline-status-filter"
                value={query.status}
                disabled={isDisabled}
                aria-label="Status"
                onChange={(event) => onStatusChange(statusFilter.parse(event.target.value))}
              >
                <option value="All">All Stages</option>
                {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
              </select>
            </label>
            <label htmlFor="pipeline-workmode-filter">
              <span className="sr-only">Work mode</span>
              <select
                id="pipeline-workmode-filter"
                value={query.workMode}
                disabled={isDisabled}
                aria-label="Work mode"
                onChange={(event) => onWorkModeChange(event.target.value as WorkModeFilter)}
              >
                <option value="All">All Work Modes</option>
                {workModes.map((mode) => <option key={mode} value={mode}>{mode}</option>)}
              </select>
            </label>
            <label htmlFor="pipeline-location-filter">
              <span className="sr-only">Location</span>
              <select
                id="pipeline-location-filter"
                value={query.locationCategory}
                disabled={isDisabled}
                aria-label="Location"
                onChange={(event) => onLocationCategoryChange(event.target.value as LocationCategoryFilter)}
              >
                <option value="All">All Locations</option>
                {locationCategories.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </label>
            <label htmlFor="pipeline-language-filter">
              <span className="sr-only">Language</span>
              <select
                id="pipeline-language-filter"
                value={query.language}
                disabled={isDisabled}
                aria-label="Language"
                onChange={(event) => onLanguageChange(event.target.value as LanguageFilter)}
              >
                <option value="All">All Languages</option>
                {languageOptions.map((language) => (
                  <option key={language} value={language}>{language}</option>
                ))}
              </select>
            </label>
            {hasActiveFilters && (
              <button
                type="button"
                className="secondary pipeline-clear-filters"
                disabled={isDisabled}
                onClick={onClearFilters}
              >
                Clear filters
              </button>
            )}
        </div>

        <div className="pipeline-toolbar-right">
          <p className="pipeline-summary">
            {visibleCount} of {totalCount} applications
          </p>
          <div className="pipeline-view-switch" role="group" aria-label="Pipeline view">
            <button
              type="button"
              className="secondary"
              aria-label="List view"
              title="List view"
              aria-pressed={view === 'list'}
              disabled={isDisabled}
              onClick={() => onViewChange('list')}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 4.5h1M6 4.5h7M3 8h1M6 8h7M3 11.5h1M6 11.5h7" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              className="secondary"
              aria-label="Board view"
              title="Board view"
              aria-pressed={view === 'board'}
              disabled={isDisabled}
              onClick={() => onViewChange('board')}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
                <rect x="9" y="9" width="4.5" height="4.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
