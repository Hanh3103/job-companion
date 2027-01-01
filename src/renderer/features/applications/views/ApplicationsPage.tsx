import { WorkJournalPage } from '../../journal/views/WorkJournalPage';
import { AiSettingsPage } from '../../settings/views/AiSettingsPage';
import { Icon } from '../../../components/ui/Icon';
import { ResumeStageDetails } from '../../cv/views/ResumeStageDetails';
import { useCallback, useEffect, useRef, useState, type JSX } from 'react';
import { InterviewStageDetails } from '../../interview/views/InterviewStageDetails';
import { AppSidebar } from '../../../components/layout/AppSidebar';
import { DashboardPage } from '../../dashboard/views/DashboardPage';
import { ActivityPanel } from '../../activity/views/ActivityPanel';
import { ResumeLibraryPage } from '../../cv/views/ResumeLibraryPage';
import { QuestionBankPage } from '../../questionBank/views/QuestionBankPage';
import { CvDraftPanel } from '../../cv/views/CvDraftPanel';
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
  const [interviewRefreshToken, setInterviewRefreshToken] = useState(0);
  const [detailNotice, setDetailNotice] = useState('');
  const [resumeAiConnection, setResumeAiConnection] = useState<{ applicationId: string; connected: boolean | null } | null>(null);
  const reportResumeAiConnection = useCallback((applicationId: string, connected: boolean | null): void => {
    setResumeAiConnection({ applicationId, connected });
  }, []);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousScreen = useRef('pipeline');
  const pendingStatusFocus = useRef<string | null>(null);
  const isBusy = presenter.isSaving || presenter.isDeleting || presenter.isChangingStatus
    || presenter.activityGuard.isBusy || presenter.cvGuard.isBusy;
  const isPipeline = presenter.screen === 'pipeline';
  const isDashboard = presenter.screen === 'dashboard';
  const isBaseCv = presenter.screen === 'cv';
  const isQuestions = presenter.screen === 'questions';
  const isSettings = presenter.screen === 'settings';
  const isJournal = presenter.screen === 'journal';
  const journalNavigation = useRef<((action: () => void) => void) | null>(null);
  const registerJournalNavigation = useCallback((guard: ((action: () => void) => void) | null): void => {
    journalNavigation.current = guard;
  }, []);
  function navigate(action: () => void): void {
    if (isJournal && journalNavigation.current) journalNavigation.current(action);
    else action();
  }
  const isResumeDetails = presenter.screen === 'details' && presenter.selectedApplication?.status === 'Resume';
  const isInterviewDetails = presenter.screen === 'details' && presenter.selectedApplication?.status === 'Interview';
  const isStageDetails = isResumeDetails || isInterviewDetails;
  const routeKey = presenter.screen + ':' + (presenter.selectedApplication?.id ?? 'new');
  let title = isDashboard ? 'Dashboard' : isBaseCv ? 'Resume' : isQuestions ? 'Questions' : 'Pipeline';
  let subtitle = isDashboard || isBaseCv || isQuestions ? 'Stored only on this computer'
    : presenter.applications.length + ' applications · Stored only on this computer';

  if (!isPipeline && !isDashboard && !isBaseCv && !isQuestions && !isSettings) {
    title = presenter.selectedApplication?.position ?? 'New application';
    subtitle = presenter.selectedApplication?.company ?? 'Create a locally saved application';
  }

  useEffect(() => {
    if (previousScreen.current !== routeKey) { headingRef.current?.focus(); setDetailNotice(''); }
    previousScreen.current = routeKey;
  }, [routeKey]);

  useEffect(() => {
    if (presenter.isChangingStatus || !pendingStatusFocus.current) return;
    const control = document.getElementById('application-status-' + pendingStatusFocus.current);
    const menu = control?.closest('details');
    const target = menu && !menu.open
      ? document.getElementById('application-open-' + pendingStatusFocus.current) : control;
    if (target instanceof HTMLElement) target.focus();
    else headingRef.current?.focus();
    pendingStatusFocus.current = null;
  }, [presenter.isChangingStatus, presenter.visibleApplications]);

  function handleStatusChange(id: string, status: ApplicationStatus): void {
    pendingStatusFocus.current = id;
    void presenter.changeApplicationStatus(id, status);
  }

  return (
    <div className={
      isInterviewDetails
        ? 'app-shell is-interview-details'
        : isResumeDetails
          ? 'app-shell is-resume-details'
          : 'app-shell'
    }>
      {!isStageDetails && <AppSidebar
        isJournalCurrent={isJournal}
        onJournal={() => navigate(presenter.openJournal)}
        isSettingsCurrent={isSettings}
        onSettings={() => navigate(presenter.openSettings)}
        isDashboardCurrent={isDashboard}
        onDashboard={() => navigate(presenter.openDashboard)}
        isPipelineCurrent={isPipeline}
        isBaseCvCurrent={isBaseCv}
        isQuestionsCurrent={isQuestions}
        isDisabled={isBusy || presenter.isLoading}
        onPipeline={() => navigate(presenter.returnToPipeline)}
        onBaseCv={isBaseCv ? () => undefined : () => navigate(presenter.openBaseCv)}
        onQuestions={isQuestions ? () => undefined : () => navigate(presenter.openQuestions)}
      />}
      <div className="app-main">
        {!isSettings && !isJournal && !isQuestions && <header className={isStageDetails ? 'pipeline-page-header resume-context-header' : 'pipeline-page-header'}>
          <div>
            {!isPipeline && !isDashboard && !isBaseCv && !isQuestions && (
              <button
                type="button"
                className="secondary back-to-pipeline icon-label"
                disabled={isBusy}
                onClick={presenter.returnToPipeline}
              >
                <Icon name="arrowLeft" size={16} /> {isStageDetails ? 'Pipeline' : 'Back to pipeline'}
              </button>
            )}
              <div className={isStageDetails ? 'resume-context-copy' : undefined}>
                <div className={isStageDetails ? 'resume-context-title' : undefined}>
                  <h1 ref={headingRef} tabIndex={-1}>{title}</h1>
                  {isResumeDetails && <span className="resume-stage-pill">Resume</span>}
                  {isInterviewDetails && <span className="resume-stage-pill">Interview</span>}
                </div>
                <p className={isStageDetails ? 'resume-context-subtitle' : undefined}>
                  <span>{subtitle}</span>
                  {isStageDetails && <><span><Icon name="calendar" size={16} />Deadline: <strong>{presenter.selectedApplication?.deadline || 'Not specified'}</strong></span><span><Icon name="shield" size={16} />Offline desktop mode</span></>}
                </p>
              </div>
          </div>
          {presenter.screen === 'details' && presenter.selectedApplication && <div className="resume-context-switcher">
              <label className="resume-application-selector">Application<select value={presenter.selectedApplication.id} disabled={isBusy} onChange={event => { const selected = presenter.applications.find(item => item.id === event.target.value); if (selected) presenter.selectApplication(selected); }}>{presenter.applications.map(item => <option key={item.id} value={item.id}>{item.position} — {item.company}</option>)}</select></label>
              {isResumeDetails && resumeAiConnection?.applicationId === presenter.selectedApplication.id && resumeAiConnection.connected === false && <span className="resume-ai-disconnected-pill" role="status"><Icon name="cloud_off" size={16} />AI disconnected</span>}
            </div>}
          {isPipeline && (
            <button
              type="button"
              disabled={isBusy || presenter.isLoading || Boolean(presenter.listError)}
              onClick={presenter.addApplication}
            >
              Add application
            </button>
          )}
        </header>}
        {(detailNotice || presenter.notice) && (
          <div className="notice" role="status">
            <span>{detailNotice || presenter.notice}</span>
            <button type="button" className="secondary" onClick={() => { setDetailNotice(''); presenter.dismissNotice(); }}>
              Dismiss
            </button>
          </div>
        )}
        <main className={isSettings ? 'pipeline-main ai-settings-main' : isJournal ? 'pipeline-main journal-main' : 'pipeline-main'}>
          {isJournal && <WorkJournalPage onGuardChange={presenter.setCvGuard} onRegisterNavigation={registerJournalNavigation} />}
          {isSettings && <AiSettingsPage onGuardChange={presenter.setCvGuard} />}
          {isDashboard && (
            <DashboardPage
              isDisabled={isBusy || presenter.isLoading}
              onApplication={presenter.selectApplication}
              onPipeline={presenter.openPipeline}
            />
          )}
          {isBaseCv && (
            <ResumeLibraryPage
              isDisabled={isBusy || presenter.isLoading}
              onGuardChange={presenter.setCvGuard}
            />
          )}
          {isQuestions && (
            <QuestionBankPage
              applications={presenter.applications}
              isDisabled={isBusy || presenter.isLoading}
              onGuardChange={presenter.setCvGuard}
            />
          )}
          {isPipeline && (
            <section aria-label="Application pipeline">
              <PipelineToolbar
                query={presenter.pipelineQuery}
                view={presenter.pipelineView}
                visibleCount={presenter.visibleApplications.length}
                totalCount={presenter.applications.length}
                hasActiveFilters={presenter.hasActiveFilters}
                isDisabled={isBusy || presenter.isLoading || Boolean(presenter.listError)}
                onSearchChange={presenter.changeSearchQuery}
                onStatusChange={presenter.changeStatusFilter}
                onWorkModeChange={presenter.changeWorkModeFilter}
                onLocationCategoryChange={presenter.changeLocationCategoryFilter}
                onLanguageChange={presenter.changeLanguageFilter}
                onSortChange={presenter.changeSort}
                onClearFilters={presenter.clearFilters}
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
                    <div className="empty" role="status">
                      <p>
                        {presenter.applications.length === 0
                          ? 'No applications yet. Add your first application.'
                          : 'No applications match your current search or filters.'}
                      </p>
                      {presenter.applications.length > 0 && presenter.hasActiveFilters && (
                        <button
                          type="button"
                          className="secondary"
                          disabled={isBusy}
                          onClick={presenter.clearFilters}
                        >
                          Clear filters
                        </button>
                      )}
                    </div>
                  )}
                  {presenter.pipelineView === 'board' ? (
                    <ApplicationBoard
                      columns={presenter.pipelineColumns}
                      selectedApplicationId={presenter.selectedApplication?.id}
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
                {presenter.saveError && <p className="alert" role="alert">{presenter.saveError}</p>}
                {presenter.selectedApplication.status === 'Resume' ? <ResumeStageDetails
                  key={'resume-' + presenter.selectedApplication.id}
                  application={presenter.selectedApplication}
                  onAiConnectionChange={reportResumeAiConnection}
                  onOpenAiSettings={presenter.openSettings}
                  isDisabled={presenter.isSaving || presenter.isDeleting || presenter.isChangingStatus || presenter.activityGuard.isBusy}
                  recordingDisabled={presenter.activityGuard.isDirty}
                  onGuardChange={presenter.setCvGuard}
                  onOpenBaseCv={presenter.openBaseCv}
                  onEdit={presenter.editApplication}
                  onDelete={presenter.requestDelete}
                  onRecordApplied={presenter.recordApplied}
                /> : presenter.selectedApplication.status === 'Interview' ? <InterviewStageDetails
                  key={'interview-' + presenter.selectedApplication.id}
                  application={presenter.selectedApplication}
                  isDisabled={presenter.isSaving || presenter.isDeleting || presenter.isChangingStatus || presenter.activityGuard.isBusy}
                  refreshToken={interviewRefreshToken}
                    onAppointmentsChanged={() => setInterviewRefreshToken(value => value + 1)}
                    onFeedback={setDetailNotice}
                  onGuardChange={presenter.setCvGuard}
                  onOpenBaseCv={presenter.openBaseCv}
                  onEdit={presenter.editApplication}
                  onDelete={presenter.requestDelete}
                /> : <>
              <ApplicationDetails
                application={presenter.selectedApplication}
                isDisabled={isBusy}
                onEdit={presenter.editApplication}
                onDelete={presenter.requestDelete}
              />
              <CvDraftPanel
                key={'cv-' + presenter.selectedApplication.id}
                application={presenter.selectedApplication}
                isDisabled={presenter.isSaving || presenter.isDeleting || presenter.isChangingStatus}
                onGuardChange={presenter.setCvGuard}
                onOpenBaseCv={presenter.openBaseCv}
              />
                </>}
              <details className="application-activity-reference" open={isStageDetails ? undefined : true}><summary>Activity &amp; history</summary><ActivityPanel
                key={presenter.selectedApplication.id}
                applicationId={presenter.selectedApplication.id}
                  refreshToken={presenter.selectedApplication.updatedAt + ':' + interviewRefreshToken}
                isDisabled={presenter.isSaving || presenter.isDeleting || presenter.isChangingStatus}
                onGuardChange={presenter.setActivityGuard}
                onInterviewChange={() => setInterviewRefreshToken((value) => value + 1)}
              /></details>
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
