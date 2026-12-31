import {
  statuses,
  type Application,
  type ApplicationInput,
  type StatusFilter,
} from '../../../../shared/contracts/application';

export type PipelineView = 'board' | 'list';
export type ApplicationScreen = 'dashboard' | 'pipeline' | 'cv' | 'questions' | 'details' | 'form' | 'settings' | 'journal';
export type ApplicationStatus = Application['status'];
export type WorkModeFilter = 'All' | Exclude<Application['workMode'], ''>;
export type LocationCategoryFilter = 'All' | Exclude<Application['locationCategory'], ''>;
export type LanguageFilter = 'All' | ApplicationInput['requiredLanguages'][number];
export type PipelineSort = 'deadline-asc' | 'updated-desc' | 'applied-desc' | 'company-asc';

export interface PipelineQuery {
  search: string;
  status: StatusFilter;
  workMode: WorkModeFilter;
  locationCategory: LocationCategoryFilter;
  language: LanguageFilter;
  sort: PipelineSort;
}

export const defaultPipelineQuery: PipelineQuery = {
  search: '',
  status: 'All',
  workMode: 'All',
  locationCategory: 'All',
  language: 'All',
  sort: 'deadline-asc',
};

export interface PipelineColumn {
  status: ApplicationStatus;
  applications: Application[];
}

function normalizeQuery(queryOrFilter: StatusFilter | Partial<PipelineQuery>): PipelineQuery {
  if (typeof queryOrFilter === 'string') {
    return { ...defaultPipelineQuery, status: queryOrFilter };
  }
  return { ...defaultPipelineQuery, ...queryOrFilter };
}

export function hasActivePipelineFilters(query: PipelineQuery): boolean {
  return query.search.trim().length > 0
    || query.status !== 'All'
    || query.workMode !== 'All'
    || query.locationCategory !== 'All'
    || query.language !== 'All';
}

function matchesSearch(application: Application, normalizedSearch: string): boolean {
  if (!normalizedSearch) return true;
  return application.company.toLowerCase().includes(normalizedSearch)
    || application.position.toLowerCase().includes(normalizedSearch)
    || application.location.toLowerCase().includes(normalizedSearch);
}

function compareApplications(first: Application, second: Application, sort: PipelineSort): number {
  switch (sort) {
    case 'updated-desc':
      return second.updatedAt.localeCompare(first.updatedAt) || first.id.localeCompare(second.id);
    case 'applied-desc':
      return (second.appliedDate || '0000-00-00').localeCompare(first.appliedDate || '0000-00-00')
        || first.id.localeCompare(second.id);
    case 'company-asc':
      return first.company.localeCompare(second.company)
        || first.position.localeCompare(second.position)
        || first.id.localeCompare(second.id);
    case 'deadline-asc':
    default:
      return (first.deadline || '9999-99-99').localeCompare(second.deadline || '9999-99-99')
        || first.id.localeCompare(second.id);
  }
}

export function selectApplications(
  applications: Application[],
  queryOrFilter: StatusFilter | Partial<PipelineQuery> = 'All',
): Application[] {
  const query = normalizeQuery(queryOrFilter);
  const normalizedSearch = query.search.trim().toLowerCase();

  return applications
    .filter((application) => (query.status === 'All' || application.status === query.status)
      && (query.workMode === 'All' || application.workMode === query.workMode)
      && (query.locationCategory === 'All' || application.locationCategory === query.locationCategory)
      && (query.language === 'All' || application.requiredLanguages.includes(query.language))
      && matchesSearch(application, normalizedSearch))
    .sort((first, second) => compareApplications(first, second, query.sort));
}

export function buildPipelineColumns(
  applications: Application[],
  queryOrFilter: StatusFilter | Partial<PipelineQuery> = 'All',
): PipelineColumn[] {
  const query = normalizeQuery(queryOrFilter);
  const visibleApplications = selectApplications(applications, query);

  return statuses
    .filter((status) => query.status === 'All' || status === query.status)
    .map((status) => ({
      status,
      applications: visibleApplications.filter((application) => application.status === status),
    }));
}
