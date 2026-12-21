import { Icon } from '../ui/Icon';
import type { JSX } from 'react';
import './sidebar.css';

interface AppSidebarProps {
  isDashboardCurrent: boolean;
  isPipelineCurrent: boolean;
  isBaseCvCurrent?: boolean;
  isDisabled: boolean;
  onDashboard: () => void;
  onPipeline: () => void;
  onBaseCv?: () => void;
}

export function AppSidebar({
  isDashboardCurrent, isPipelineCurrent, isBaseCvCurrent = false, isDisabled, onDashboard, onPipeline, onBaseCv,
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
          <Icon name="dashboard" /> Dashboard
        </button>
        <button
          type="button"
          className="sidebar-link"
          aria-current={isPipelineCurrent ? 'page' : undefined}
          disabled={isDisabled}
          onClick={onPipeline}
        >
          <Icon name="pipeline" /> Pipeline
        </button>
        {onBaseCv && (
          <button
            type="button"
            className="sidebar-link"
            aria-current={isBaseCvCurrent ? 'page' : undefined}
            disabled={isDisabled}
            onClick={onBaseCv}
          >
            <Icon name="file" /> Resume
          </button>
        )}
      </nav>
      <p className="sidebar-privacy">Local only · No account required</p>
    </aside>
  );
}
