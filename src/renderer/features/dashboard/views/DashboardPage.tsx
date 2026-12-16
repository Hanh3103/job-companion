import type { JSX } from 'react';
import type { Application, StatusFilter } from '../../../../shared/contracts/application';
import { entryKindLabels } from '../../../../shared/contracts/activity';
import { useDashboardPresenter } from '../presenters/useDashboardPresenter';
import './dashboard.css';

interface DashboardPageProps {
  isDisabled: boolean;
  onApplication: (application: Application) => void;
  onPipeline: (filter: StatusFilter) => void;
}

export function DashboardPage({ isDisabled, onApplication, onPipeline }: DashboardPageProps): JSX.Element {
  const presenter = useDashboardPresenter();
  const dashboard = presenter.dashboard;
  return (
    <section className="dashboard" aria-label="Job search dashboard">
      <div className="section-heading">
        <h2>Job search overview</h2>
        <button
          type="button"
          className="secondary"
          disabled={presenter.isLoading}
          onClick={() => { void presenter.load(); }}
        >
          Refresh
        </button>
      </div>
      {presenter.isLoading && <p role="status">Loading dashboard…</p>}
      {presenter.error && <p className="alert" role="alert">{presenter.error} Use Refresh to retry.</p>}
      {!presenter.isLoading && !presenter.error && dashboard && (
        <>
          <div className="dashboard-totals">
            <div><span>Tracked applications</span><strong>{dashboard.total}</strong></div>
            <div><span>Upcoming interviews</span><strong>{dashboard.upcoming.length}</strong></div>
            <div><span>Open next steps and follow-ups</span><strong>{dashboard.followUps.length}</strong></div>
          </div>
          {dashboard.total === 0 && <p className="empty">No applications yet. Open Pipeline to add your first one.</p>}
          <section className="dashboard-card" aria-labelledby="dashboard-stages">
            <h3 id="dashboard-stages">Applications by stage</h3>
            <ul className="dashboard-stages">
              {dashboard.stages.map((stage) => (
                <li key={stage.status}>
                  <button
                    type="button"
                    className="secondary"
                    disabled={isDisabled}
                    onClick={() => onPipeline(stage.status)}
                  >
                    <span>{stage.status}</span>
                    <span>{stage.count} · {stage.share.toFixed(1)}%</span>
                  </button>
                  <progress
                    value={stage.count}
                    max={Math.max(dashboard.total, 1)}
                    aria-label={stage.status + ' share'}
                  />
                </li>
              ))}
            </ul>
          </section>
          <section className="dashboard-card" aria-labelledby="dashboard-interviews">
            <h3 id="dashboard-interviews">Upcoming scheduled interviews</h3>
            {dashboard.upcoming.length === 0 && <p>No future scheduled interviews.</p>}
            <ul className="dashboard-items">
              {dashboard.upcoming.map((interview) => {
                const application = dashboard.applications.get(interview.applicationId);
                if (!application) return null;
                return (
                  <li key={interview.id}>
                    <button
                      type="button"
                      className="secondary"
                      disabled={isDisabled}
                      onClick={() => onApplication(application)}
                    >
                      <strong>{interview.title}</strong>
                      <span>{application.position} · {application.company}</span>
                      <span>{interview.localDate} {interview.localTime} · {interview.timeZone} (UTC{interview.utcOffset})</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="dashboard-card" aria-labelledby="dashboard-follow-ups">
            <h3 id="dashboard-follow-ups">Open next steps and follow-ups</h3>
            {dashboard.followUps.length === 0 && <p>No open next steps or follow-ups.</p>}
            <ul className="dashboard-items">
              {dashboard.followUps.map((entry) => {
                const application = dashboard.applications.get(entry.applicationId);
                if (!application) return null;
                return (
                  <li key={entry.id}>
                    <button
                      type="button"
                      className="secondary"
                      disabled={isDisabled}
                      onClick={() => onApplication(application)}
                    >
                      <strong>{entry.title}</strong>
                      <span>{entryKindLabels[entry.kind]} · {application.company} · {application.position}</span>
                      <span>{entry.dueDate ? 'Due ' + entry.dueDate : 'No due date'}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </>
      )}
    </section>
  );
}
