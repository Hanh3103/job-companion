import { useEffect, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { ApplicationJobReference } from '../../applications/views/ApplicationJobReference';
import type { Application } from '../../../../shared/contracts/application';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { UnsavedChangesDialog } from '../../applications/views/UnsavedChangesDialog';
import { CvDraftContent } from '../../cv/views/CvDraftPanel';
import { useCvDraftPresenter } from '../../cv/presenters/useCvDraftPresenter';
import { Icon } from '../../../components/ui/Icon';
import { useInterviewWorkspacePresenter, type InterviewWorkspaceTab } from '../presenters/useInterviewWorkspacePresenter';
import { InterviewRoundProgress, roundAppointment } from './InterviewRoundProgress';
import { ScheduleInterviewDialog } from './ScheduleInterviewDialog';
import { useMockPrepPresenter } from '../presenters/useMockPrepPresenter';
import type { InterviewRound } from '../../../../shared/contracts/interviewPrep';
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
  onAppointmentsChanged: () => void;
  onFeedback: (message: string) => void;
}

export function InterviewStageDetails({
  application,
  isDisabled,
  refreshToken = 0,
  onGuardChange,
  onOpenBaseCv,
  onEdit,
  onDelete,
  onAppointmentsChanged,
  onFeedback,
}: InterviewStageDetailsProps): JSX.Element {
  const [workspaceGuard, setWorkspaceGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const [draftGuard, setDraftGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const workspace = useInterviewWorkspacePresenter(application, setWorkspaceGuard, refreshToken);
  const draft = useCvDraftPresenter(application, setDraftGuard);
  const [mockGuard, setMockGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const [appointmentGuard, setAppointmentGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const [appointmentRound, setAppointmentRound] = useState<InterviewRound | null>(null);
  const [pendingAction, setPendingAction] = useState<{ run: () => void; discard: boolean } | null>(null);
  const mock = useMockPrepPresenter(application, workspace.activeRound, workspace.selectedQuestion, setMockGuard);
  useEffect(() => { if (mock.notice) onFeedback(mock.notice); }, [mock.notice, onFeedback]);
  function protectMock(run: () => void, discard = true): void {
    if (mock.busy || mock.loading || appointmentGuard.isBusy) return;
    if (mock.dirty) setPendingAction({ run, discard }); else run();
  }

  const mockTabRef = useRef<HTMLButtonElement>(null);
  const notesTabRef = useRef<HTMLButtonElement>(null);
  const statusFocus = useRef<HTMLSelectElement | null>(null);
  const selectorRef = useRef<HTMLSelectElement>(null);
  const addQuestionRef = useRef<HTMLButtonElement>(null);
  const lastQuestionFocusSignal = useRef(workspace.questionFocusSignal);

  useLayoutEffect(() => {
    onGuardChange({
      isBusy: workspaceGuard.isBusy || draftGuard.isBusy || mockGuard.isBusy || appointmentGuard.isBusy,
      isDirty: workspaceGuard.isDirty || draftGuard.isDirty || mockGuard.isDirty || appointmentGuard.isDirty,
    });
  }, [workspaceGuard, draftGuard, mockGuard, appointmentGuard, onGuardChange]);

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

  const busy = isDisabled || workspace.isBusy || mock.busy || Boolean(appointmentRound);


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
        interviews={workspace.interviews}
        onAppointment={round => setAppointmentRound(round)}
        onSelectRound={round => protectMock(() => workspace.selectRound(round))}
        onOpenWorkspace={(round, tab) => round === workspace.activeRound ? workspace.setActiveTab(tab) : protectMock(() => workspace.openWorkspace(round, tab))}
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
            application={application}
            mock={mock}
            onSelectQuestion={key => protectMock(() => workspace.selectQuestion(key))}
            onNextQuestion={() => protectMock(workspace.nextQuestion)}
            onUseMaster={() => protectMock(mock.useMaster, false)}
              onLoadVariant={() => protectMock(mock.loadVariant, false)}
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

      <ApplicationJobReference application={application} disabled={busy} onEdit={onEdit} onDelete={onDelete} />

      {appointmentRound && <ScheduleInterviewDialog key={appointmentRound} applicationId={application.id} round={appointmentRound} existing={roundAppointment(workspace.interviews, appointmentRound)} onClose={() => setAppointmentRound(null)} onSaved={message => { void workspace.loadInterviews(); onAppointmentsChanged(); if (message) onFeedback(message); setAppointmentRound(null); }} onGuardChange={setAppointmentGuard} />}
      {pendingAction && <UnsavedChangesDialog onKeepEditing={() => setPendingAction(null)} onDiscard={() => { const action = pendingAction; setPendingAction(null); if (action.discard) mock.discardChanges(); action.run(); }} />}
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
