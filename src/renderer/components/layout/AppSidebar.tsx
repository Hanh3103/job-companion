import type { JSX } from 'react';
import './sidebar.css';

interface AppSidebarProps {
  isDashboardCurrent: boolean;
  isPipelineCurrent: boolean;
  isDisabled: boolean;
  onDashboard: () => void;
  onPipeline: () => void;
}

export function AppSidebar({
  isDashboardCurrent, isPipelineCurrent, isDisabled, onDashboard, onPipeline,
}: AppSidebarProps): JSX.Element {
  return (
    <aside className="app-sidebar" aria-label="Application navigation">
      <div className="app-brand">Job Companion</div>
      <nav aria-label="Main navigation">
        <button
          type="button"
          className="sidebar-link"
          aria-current={isDashboardCurrent ? 'page' : undefined}
          disabled={isDisabled}
          onClick={onDashboard}
        >
          Dashboard
        </button>
        <button
          type="button"
          className="sidebar-link"
          aria-current={isPipelineCurrent ? 'page' : undefined}
          disabled={isDisabled}
          onClick={onPipeline}
        >
          Pipeline
        </button>
      </nav>
      <p className="sidebar-privacy">Local only · No account required</p>
    </aside>
  );
}
