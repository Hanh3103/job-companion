import { Icon } from '../ui/Icon';
import type { JSX } from 'react';
import './sidebar.css';

interface AppSidebarProps {
  isJournalCurrent?: boolean;
  onJournal?: () => void;
  isSettingsCurrent?: boolean;
  onSettings?: () => void;
  isDashboardCurrent: boolean;
  isPipelineCurrent: boolean;
  isBaseCvCurrent?: boolean;
  isQuestionsCurrent?: boolean;
  isDisabled: boolean;
  onDashboard: () => void;
  onPipeline: () => void;
  onBaseCv?: () => void;
  onQuestions?: () => void;
}

export function AppSidebar({
  isJournalCurrent = false,
  onJournal,
  isSettingsCurrent = false,
  onSettings,
  isDashboardCurrent,
  isPipelineCurrent,
  isBaseCvCurrent = false,
  isQuestionsCurrent = false,
  isDisabled,
  onDashboard,
  onPipeline,
  onBaseCv,
  onQuestions,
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
        {onJournal && (
          <button
            type="button"
            className="sidebar-link"
            aria-current={isJournalCurrent ? 'page' : undefined}
            disabled={isDisabled}
            onClick={onJournal}
          >
            <Icon name="file" /> Work Journal
          </button>
        )}
        {onQuestions && (
          <button
            type="button"
            className="sidebar-link"
            aria-current={isQuestionsCurrent ? 'page' : undefined}
            disabled={isDisabled}
            onClick={onQuestions}
          >
            <Icon name="edit" /> Questions
          </button>
        )}
        {onSettings && <button type="button" className="sidebar-link"
          aria-current={isSettingsCurrent ? 'page' : undefined} disabled={isDisabled} onClick={onSettings}>
          <Icon name="shield" /> Settings
        </button>}
      </nav>
      <p className="sidebar-privacy">Tracking stays local · AI opt-in</p>
    </aside>
  );
}
