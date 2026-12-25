import { useEffect, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { UnsavedChangesDialog } from '../../applications/views/UnsavedChangesDialog';
import { CvDraftContent } from '../../cv/views/CvDraftPanel';
import { useCvDraftPresenter } from '../../cv/presenters/useCvDraftPresenter';
import { Icon } from '../../../components/ui/Icon';
import { useInterviewWorkspacePresenter, type InterviewWorkspaceTab } from '../presenters/useInterviewWorkspacePresenter';
import { InterviewRoundProgress } from './InterviewRoundProgress';
import { MockInterviewPanel } from './MockInterviewPanel';
import { PrepareNotesPanel } from './PrepareNotesPanel';
import './interviewStage.css';

interface InterviewStageDetailsProps {
  application: Application;
  isDisabled: boolean;
  refreshToken?: number;
  onGuardChange: (guard: ActivityGuard) => void;
  onOpenBaseCv: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function InterviewStageDetails({
  application,
  isDisabled,
  refreshToken = 0,
  onGuardChange,
  onOpenBaseCv,
  onEdit,
  onDelete,
}: InterviewStageDetailsProps): JSX.Element {
  const [workspaceGuard, setWorkspaceGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const [draftGuard, setDraftGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const workspace = useInterviewWorkspacePresenter(application, setWorkspaceGuard, refreshToken);
  const draft = useCvDraftPresenter(application, setDraftGuard);

  const mockTabRef = useRef<HTMLButtonElement>(null);
  const notesTabRef = useRef<HTMLButtonElement>(null);
  const statusFocus = useRef<HTMLSelectElement | null>(null);
  const selectorRef = useRef<HTMLSelectElement>(null);
  const addQuestionRef = useRef<HTMLButtonElement>(null);
  const lastQuestionFocusSignal = useRef(workspace.questionFocusSignal);

  useLayoutEffect(() => {
    onGuardChange({
      isBusy: workspaceGuard.isBusy || draftGuard.isBusy,
      isDirty: workspaceGuard.isDirty || draftGuard.isDirty,
    });
  }, [workspaceGuard, draftGuard, onGuardChange]);

  useEffect(() => () => {
    onGuardChange({ isBusy: false, isDirty: false });
  }, [onGuardChange]);

  useLayoutEffect(() => {
    if (workspace.isBusy || !statusFocus.current) return;
    const control = statusFocus.current;
    statusFocus.current = null;
    if (!control.disabled && document.hasFocus()
      && (document.activeElement === document.body || document.activeElement === control)) {
      control.focus();
    }
  }, [workspace.isBusy]);

  useEffect(() => {
    if (workspace.questionFocusSignal === lastQuestionFocusSignal.current) return;
    lastQuestionFocusSignal.current = workspace.questionFocusSignal;
    const selector = selectorRef.current;
    const addButton = addQuestionRef.current;
    if (selector && !selector.disabled) selector.focus();
    else if (addButton && !addButton.disabled) addButton.focus();
  }, [workspace.questionFocusSignal]);

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next: InterviewWorkspaceTab = event.key === 'Home'
      ? 'mock'
      : event.key === 'End'
        ? 'notes'
        : workspace.activeTab === 'mock' ? 'notes' : 'mock';
    workspace.setActiveTab(next);
    (next === 'mock' ? mockTabRef : notesTabRef).current?.focus();
  }

  function handleStatusChange(round: typeof workspace.activeRound, value: string): void {
    statusFocus.current = document.activeElement instanceof HTMLSelectElement
      ? document.activeElement
      : null;
    workspace.changeProgress(round, value);
  }

  const busy = isDisabled || workspace.isBusy;
  const metadata: [string, string][] = [
    ['Employment type', application.employmentType],
    ['Company type', application.companyType],
    ['Source', application.submissionRoute],
    ['Saved date', application.createdAt.slice(0, 10)],
    ['Application link', application.applicationLink],
    ['Location category', application.locationCategory],
    ['Location', application.location],
    ['Work mode', application.workMode],
    ['Required languages', application.requiredLanguages.join(', ')],
    ['Applied date', application.appliedDate],
  ];

  return (
    <div className="interview-stage">
      <InterviewRoundProgress
        statuses={workspace.roundStatuses}
        activeRound={workspace.activeRound}
        progressLoading={workspace.progressLoading}
        progressLoadError={workspace.progressLoadError}
        savingRound={workspace.savingRound}
        pendingProgressRound={workspace.pendingProgressRound}
        progressSaveError={workspace.progressSaveError}
        interviewsLoading={workspace.interviewsLoading}
        interviewsError={workspace.interviewsError}
        disabled={busy}
        onSelectRound={workspace.selectRound}
        onOpenWorkspace={workspace.openWorkspace}
        onStatusChange={handleStatusChange}
        onRetryProgress={() => { void workspace.loadProgress(); }}
        onReloadProgress={workspace.reloadSavedProgress}
        onRetryInterviews={() => { void workspace.loadInterviews(); }}
      />

      <section className="interview-surface interview-workspace" aria-label="Interview preparation workspace">
        <div className="interview-tabs" role="tablist" aria-label="Interview workspace sections">
          <button
            ref={mockTabRef}
            type="button"
            role="tab"
            id="interview-tab-mock"
            aria-controls="interview-panel-mock"
            aria-selected={workspace.activeTab === 'mock'}
            tabIndex={workspace.activeTab === 'mock' ? 0 : -1}
            className={'interview-tab' + (workspace.activeTab === 'mock' ? ' is-current' : '')}
            onClick={() => workspace.setActiveTab('mock')}
            onKeyDown={handleTabKey}
          >
            <Icon name="edit" size={16} />Mock interview
          </button>
          <button
            ref={notesTabRef}
            type="button"
            role="tab"
            id="interview-tab-notes"
            aria-controls="interview-panel-notes"
            aria-selected={workspace.activeTab === 'notes'}
            tabIndex={workspace.activeTab === 'notes' ? 0 : -1}
            className={'interview-tab' + (workspace.activeTab === 'notes' ? ' is-current' : '')}
            onClick={() => workspace.setActiveTab('notes')}
            onKeyDown={handleTabKey}
          >
            <Icon name="file" size={16} />Prepare notes
          </button>
        </div>

        <div
          id="interview-panel-mock"
          role="tabpanel"
          aria-labelledby="interview-tab-mock"
          tabIndex={0}
          hidden={workspace.activeTab !== 'mock'}
        >
          <MockInterviewPanel
            workspace={workspace}
            isDisabled={isDisabled}
            selectorRef={selectorRef}
            addQuestionRef={addQuestionRef}
          />
        </div>

        <div
          id="interview-panel-notes"
          role="tabpanel"
          aria-labelledby="interview-tab-notes"
          tabIndex={0}
          hidden={workspace.activeTab !== 'notes'}
        >
          <PrepareNotesPanel workspace={workspace} isDisabled={isDisabled} />
        </div>

        <details className="interview-text-draft" open={draft.isEditing || undefined}>
          <summary>
            <span className="icon-label"><Icon name="edit" size={16} />Optional CV draft editor</span>
          </summary>
          <CvDraftContent
            application={application}
            isDisabled={isDisabled || workspace.isSavingAny}
            onGuardChange={setDraftGuard}
            onOpenBaseCv={onOpenBaseCv}
            presenter={draft}
          />
        </details>
      </section>

      <section className="interview-surface" aria-labelledby="interview-job-heading">
        <header className="interview-section-heading">
          <div>
            <h2 id="interview-job-heading"><Icon name="briefcase" size={20} />Job details</h2>
            <p>Reference the saved posting and requirements while preparing for interviews.</p>
          </div>
          <div className="interview-actions">
            {application.location && (
              <span className="badge status-interviewing">
                <Icon name="pin" size={16} />
                {application.location}{application.workMode ? ' · ' + application.workMode : ''}
              </span>
            )}
            <button type="button" className="secondary" disabled={busy} onClick={onEdit}>
              <Icon name="edit" size={16} />Edit application
            </button>
            <button type="button" className="secondary danger" disabled={busy} onClick={onDelete}>
              <Icon name="trash" size={16} />Delete
            </button>
          </div>
        </header>

        <div className="interview-job-grid">
          <div>
            <h3><Icon name="file" size={18} />Role summary</h3>
            <p className="interview-job-text">
              {application.jobDescription || 'No job description saved.'}
            </p>
            <h3><Icon name="checklist" size={18} />Key requirements</h3>
            <p className="interview-job-text">
              {application.positionRequirement || 'No position requirements saved.'}
            </p>
          </div>
          <dl className="interview-posting-metadata">
            {metadata.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value || 'Not specified'}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {workspace.isRoundDiscardOpen && (
        <UnsavedChangesDialog
          onKeepEditing={workspace.keepEditingRound}
          onDiscard={workspace.discardRoundChanges}
        />
      )}
      {workspace.isAnswerDiscardOpen && (
        <UnsavedChangesDialog
          onKeepEditing={workspace.keepEditingAnswer}
          onDiscard={workspace.discardAnswerChanges}
        />
      )}
    </div>
  );
}
