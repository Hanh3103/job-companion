import type { JSX } from 'react';
import { useApplicationsPresenter } from '../presenters/useApplicationsPresenter';
import { ApplicationList } from './ApplicationList';
import { ApplicationForm } from './ApplicationForm';
import { UnsavedChangesDialog } from './UnsavedChangesDialog';
import { DeleteApplicationDialog } from './DeleteApplicationDialog';

export function ApplicationsPage(): JSX.Element {
  const presenter = useApplicationsPresenter();
  const isBusy = presenter.isSaving || presenter.isDeleting;

  return (
    <>
      <header className="app-header">
        <div>
          <h1>Job Companion</h1>
          <p>Application tracker · Stored only on this computer</p>
        </div>
        <span className="count">{presenter.applications.length} applications</span>
        <button
          type="button"
          disabled={isBusy || presenter.isLoading || Boolean(presenter.listError)}
          onClick={presenter.addApplication}
        >
          Add application
        </button>
      </header>
      {presenter.notice && (
        <div className="notice" role="status">
          <span>{presenter.notice}</span>
          <button
            type="button"
            className="secondary"
            onClick={presenter.dismissNotice}
            aria-label="Dismiss notification"
          >
            Dismiss
          </button>
        </div>
      )}
      <main className="workspace">
        <ApplicationList
          applications={presenter.visibleApplications}
          filter={presenter.statusFilter}
          selectedId={presenter.selectedApplication?.id}
          isDisabled={isBusy}
          isLoading={presenter.isLoading}
          error={presenter.listError}
          onFilterChange={presenter.changeStatusFilter}
          onSelect={presenter.selectApplication}
          onRetry={() => { void presenter.loadApplications(); }}
        />
        <section className="inspector" aria-label="Application details">
          {presenter.isFormOpen ? (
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
          ) : (
            <p className="empty">Select an application or add a new one.</p>
          )}
        </section>
      </main>
      {presenter.isDiscardDialogOpen && (
        <UnsavedChangesDialog onKeepEditing={presenter.keepEditing} onDiscard={presenter.discardChanges} />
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
    </>
  );
}
