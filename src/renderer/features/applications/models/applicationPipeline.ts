import {
  statuses,
  type Application,
  type StatusFilter,
} from '../../../../shared/contracts/application';

export type PipelineView = 'board' | 'list';
export type ApplicationScreen = 'dashboard' | 'pipeline' | 'details' | 'form';
export type ApplicationStatus = Application['status'];

export interface PipelineColumn {
  status: ApplicationStatus;
  applications: Application[];
}

export function selectApplications(
  applications: Application[],
  filter: StatusFilter,
): Application[] {
  return applications
    .filter((application) => filter === 'All' || application.status === filter)
    .sort((first, second) => {
      const deadlineOrder = (first.deadline || '9999-99-99')
        .localeCompare(second.deadline || '9999-99-99');
      return deadlineOrder || first.id.localeCompare(second.id);
    });
}

export function buildPipelineColumns(
  applications: Application[],
  filter: StatusFilter,
): PipelineColumn[] {
  const visibleApplications = selectApplications(applications, filter);

  return statuses
    .filter((status) => filter === 'All' || status === filter)
    .map((status) => ({
      status,
      applications: visibleApplications.filter((application) => application.status === status),
    }));
}
