import type { JSX } from 'react';

interface AppSidebarProps {
  isPipelineCurrent: boolean;
  isDisabled: boolean;
  onPipeline: () => void;
}

export function AppSidebar({
  isPipelineCurrent, isDisabled, onPipeline,
}: AppSidebarProps): JSX.Element {
  return (
    <aside className="app-sidebar" aria-label="Application navigation">
      <div className="app-brand">Job Companion</div>
      <nav aria-label="Main navigation">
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
