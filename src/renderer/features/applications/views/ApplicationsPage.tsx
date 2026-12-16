import { useEffect, useRef, type JSX } from 'react';
import { AppSidebar } from '../../../components/layout/AppSidebar';
import { DashboardPage } from '../../dashboard/views/DashboardPage';
import { ActivityPanel } from '../../activity/views/ActivityPanel';
import { useApplicationsPresenter } from '../presenters/useApplicationsPresenter';
import type { ApplicationStatus } from '../models/applicationPipeline';
import { PipelineToolbar } from './PipelineToolbar';
import { ApplicationBoard } from './ApplicationBoard';
import { ApplicationList } from './ApplicationList';
import { ApplicationDetails } from './ApplicationDetails';
import { ApplicationForm } from './ApplicationForm';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { DeleteApplicationDialog } from './DeleteApplicationDialog';
import './applications.css';

export function ApplicationsPage(): JSX.Element {
  const presenter = useApplicationsPresenter();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousScreen = useRef('pipeline');
  const pendingStatusFocus = useRef<string | null>(null);
  const isBusy = presenter.isSaving || presenter.isDeleting || presenter.isChangingStatus || presenter.activityGuard.isBusy;
  const isPipeline = presenter.screen === 'pipeline';
  const isDashboard = presenter.screen === 'dashboard';
  const routeKey = presenter.screen + ':' + (presenter.selectedApplication?.id ?? 'new');
  let title = isDashboard ? 'Dashboard' : 'Pipeline';
  let subtitle = isDashboard ? 'Stored only on this computer'
    : presenter.applications.length + ' applications · Stored only on this computer';

  if (!isPipeline && !isDashboard) {
    title = presenter.selectedApplication?.position ?? 'New application';
    subtitle = presenter.selectedApplication?.company ?? 'Create a locally saved application';
  }

  useEffect(() => {
    if (previousScreen.current !== routeKey) headingRef.current?.focus();
    previousScreen.current = routeKey;
  }, [routeKey]);

  useEffect(() => {
    if (presenter.isChangingStatus || !pendingStatusFocus.current) return;
    const control = document.getElementById('application-status-' + pendingStatusFocus.current);
    if (control instanceof HTMLElement) control.focus();
    else headingRef.current?.focus();
    pendingStatusFocus.current = null;
  }, [presenter.isChangingStatus, presenter.visibleApplications]);

  function handleStatusChange(id: string, status: ApplicationStatus): void {
    pendingStatusFocus.current = id;
    void presenter.changeApplicationStatus(id, status);
  }

  return (
    <div className="app-shell">
      <AppSidebar
        isDashboardCurrent={isDashboard}
        onDashboard={presenter.openDashboard}
        isPipelineCurrent={isPipeline}
        isDisabled={isBusy || presenter.isLoading}
        onPipeline={presenter.returnToPipeline}
      />
      <div className="app-main">
        <header className="pipeline-page-header">
          <div>
            {!isPipeline && !isDashboard && (
              <button
                type="button"
                className="secondary back-to-pipeline"
                disabled={isBusy}
                onClick={presenter.returnToPipeline}
              >
                Back to pipeline
              </button>
            )}
            <h1 ref={headingRef} tabIndex={-1}>{title}</h1>
            <p>{subtitle}</p>
          </div>
          {isPipeline && (
            <button
              type="button"
              disabled={isBusy || presenter.isLoading || Boolean(presenter.listError)}
              onClick={presenter.addApplication}
            >
              Add application
            </button>
          )}
        </header>
        {presenter.notice && (
          <div className="notice" role="status">
            <span>{presenter.notice}</span>
            <button type="button" className="secondary" onClick={presenter.dismissNotice}>
              Dismiss
            </button>
          </div>
        )}
        <main className="pipeline-main">
          {isDashboard && (
            <DashboardPage
              isDisabled={isBusy || presenter.isLoading}
              onApplication={presenter.selectApplication}
              onPipeline={presenter.openPipeline}
            />
          )}
          {isPipeline && (
            <section aria-label="Application pipeline">
              <PipelineToolbar
                filter={presenter.statusFilter}
                view={presenter.pipelineView}
                visibleCount={presenter.visibleApplications.length}
                totalCount={presenter.applications.length}
                isDisabled={isBusy || presenter.isLoading || Boolean(presenter.listError)}
                onFilterChange={presenter.changeStatusFilter}
                onViewChange={presenter.changePipelineView}
              />
              {presenter.statusError && <p className="alert" role="alert">{presenter.statusError}</p>}
              {presenter.isLoading && <p role="status">Loading applications…</p>}
              {presenter.listError && (
                <div className="alert" role="alert">
                  <p>{presenter.listError}</p>
                  <button
                    type="button"
                    disabled={presenter.isLoading}
                    onClick={() => { void presenter.loadApplications(); }}
                  >
                    Retry loading
                  </button>
                </div>
              )}
              {!presenter.isLoading && !presenter.listError && (
                <>
                  {presenter.visibleApplications.length === 0 && (
                    <p className="empty" role="status">
                      {presenter.applications.length === 0
                        ? 'No applications yet. Add your first application.'
                        : 'No applications match this status. Choose All to see every application.'}
                    </p>
                  )}
                  {presenter.pipelineView === 'board' ? (
                    <ApplicationBoard
                      columns={presenter.pipelineColumns}
                      isDisabled={isBusy}
                      updatingApplicationId={presenter.updatingApplicationId}
                      onSelect={presenter.selectApplication}
                      onStatusChange={handleStatusChange}
                    />
                  ) : (
                    <ApplicationList
                      applications={presenter.visibleApplications}
                      isDisabled={isBusy}
                      updatingApplicationId={presenter.updatingApplicationId}
                      onSelect={presenter.selectApplication}
                      onStatusChange={handleStatusChange}
                    />
                  )}
                </>
              )}
            </section>
          )}
          {presenter.screen === 'details' && presenter.selectedApplication && (
            <>
              <ApplicationDetails
                application={presenter.selectedApplication}
                isDisabled={isBusy}
                onEdit={presenter.editApplication}
                onDelete={presenter.requestDelete}
              />
              <ActivityPanel
                key={presenter.selectedApplication.id}
                applicationId={presenter.selectedApplication.id}
                isDisabled={presenter.isSaving || presenter.isDeleting || presenter.isChangingStatus}
                onGuardChange={presenter.setActivityGuard}
              />
            </>
          )}
          {presenter.screen === 'form' && (
            <ApplicationForm
              values={presenter.formValues}
              errors={presenter.fieldErrors}
              saveError={presenter.saveError}
              isEditing={presenter.selectedApplication !== null}
              isSaving={presenter.isSaving}
              isDisabled={isBusy}
              onChange={presenter.changeField}
              onSave={() => { void presenter.saveApplication(); }}
              onCancel={presenter.cancelEditing}
              onDelete={presenter.requestDelete}
            />
          )}
        </main>
      </div>
      {presenter.isDiscardDialogOpen && (
        <UnsavedChangesDialog
          onKeepEditing={presenter.keepEditing}
          onDiscard={presenter.discardChanges}
        />
      )}
      {presenter.isDeleteDialogOpen && presenter.selectedApplication && (
        <DeleteApplicationDialog
          application={presenter.selectedApplication}
          isDeleting={presenter.isDeleting}
          error={presenter.deleteError}
          onCancel={presenter.cancelDelete}
          onConfirm={() => { void presenter.confirmDelete(); }}
        />
      )}
    </div>
  );
}
