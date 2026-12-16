import { statuses } from '../../../../shared/contracts/application';
import type { DashboardData } from '../../../../shared/contracts/activity';

export function buildDashboard(data: DashboardData, now: string) {
  const applications = new Map(data.applications.map((application) => [application.id, application]));
  const total = data.applications.length;
  const stages = statuses.map((status) => {
    const count = data.applications.filter((application) => application.status === status).length;
    return { status, count, share: total === 0 ? 0 : count * 100 / total };
  });
  const upcoming = data.interviews
    .filter((interview) => interview.status === 'scheduled' && interview.startsAt >= now
      && applications.has(interview.applicationId))
    .sort((first, second) => first.startsAt.localeCompare(second.startsAt) || first.id.localeCompare(second.id));
  const followUps = data.entries
    .filter((entry) => entry.kind !== 'note' && entry.state === 'open' && applications.has(entry.applicationId))
    .sort((first, second) => (first.dueDate || '9999-99-99').localeCompare(second.dueDate || '9999-99-99')
      || first.id.localeCompare(second.id));
  return { total, stages, upcoming, followUps, applications };
}
