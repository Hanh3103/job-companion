import { UnsavedChangesDialog } from '../../applications/views/UnsavedChangesDialog';
import { ApplicationJobReference } from '../../applications/views/ApplicationJobReference';
import type { StagedMasterFile } from '../../../../shared/contracts/resumeLibrary';
import type { LibraryFileReplacement, OpenLibraryPdfRequest } from '../../../../shared/contracts/libraryPdfFiles';
import { libraryPdfFilesClient } from '../libraryPdfFilesClient';
import { LibraryPdfConflictDialog } from './LibraryPdfConflictDialog';
import { PdfChoiceError } from '../models/pdfChoiceError';
import { useResumeProgressPresenter } from '../presenters/useResumeProgressPresenter';
import { ResumeStatusControl } from './ResumeStatusControl';
import type { ResumeStep } from '../../../../shared/contracts/resumeProgress';
import { Icon, type IconName } from '../../../components/ui/Icon';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type JSX, type ReactNode } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import type { ResumeFile, ResumeFileTarget } from '../../../../shared/contracts/resumeFiles';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { useCvDraftPresenter } from '../presenters/useCvDraftPresenter';
import { useTailorResumePresenter } from '../presenters/useTailorResumePresenter';
import { MasterResumeSelector } from './MasterResumeSelector';
import { TailorResumePanel } from './TailorResumePanel';
import { FitAssessmentConsentDialog } from './FitAssessmentConsentDialog';
import { FitAssessmentResults } from './FitAssessmentResults';
import './resumeStage.css';

interface Props {
  application: Application;
  isDisabled: boolean;
  recordingDisabled: boolean;
  onGuardChange: (guard: ActivityGuard) => void;
  onOpenBaseCv: () => void;
  onOpenAiSettings?: () => void;
  onAiConnectionChange?: (applicationId: string, connected: boolean | null) => void;
  onEdit: () => void;
  onDelete: () => void;
  onRecordApplied: (date: string, version: string) => Promise<boolean>;
}
export function ResumeProgressCard({ title, status, children, icon, statusControl }: {
  title: string; status: string; children: ReactNode; icon?: IconName; statusControl?: ReactNode;
}): JSX.Element {
  return <section className="resume-progress-card" aria-label={title}><header><h3>{icon && <span className="resume-step-icon"><Icon name={icon} size={20} /></span>}<span>{title}</span></h3>{statusControl ?? <span className="badge">{status}</span>}</header><div className="resume-progress-card-body">{children}</div></section>;
}
export function ResumeStageDetails(props: Props): JSX.Element {
  const { application, isDisabled, onGuardChange } = props;
  const [draftGuard, setDraftGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const [tailorGuard, setTailorGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const draft = useCvDraftPresenter(application, setDraftGuard);
  const tailor = useTailorResumePresenter(application, draft, setTailorGuard);
  const progress = useResumeProgressPresenter(application.id);
  const tailoredTab = useRef<HTMLButtonElement>(null);
  const fitTab = useRef<HTMLButtonElement>(null);
  const statusFocus = useRef<HTMLSelectElement | null>(null);
  const [tab, setTab] = useState<'tailored' | 'fit'>('tailored');
  const [pendingMasterChange, setPendingMasterChange] = useState<{ id: string | null } | null>(null);
  function selectMaster(id: string | null): void {
    if (id === (draft.selectedMaster?.id ?? null)) return;
    if (!tailor.hasSavedTailored && tailor.isDirty) setPendingMasterChange({ id });
    else void draft.selectMaster(id);
  }
  const master = draft.selectedMaster;
  const [tailored, setTailored] = useState<ResumeFile | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [fileLoading, setFileLoading] = useState(true);
  const [fileError, setFileError] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [fileNotice, setFileNotice] = useState('');
  const [pendingPdf, setPendingPdf] = useState<StagedMasterFile | null>(null);
  const pending = useRef<{ token: string; applicationId: string; expectedVersion: string | null } | null>(null);
  const fileSession = useRef({ active: true });
  const [updatedMasterFile, setUpdatedMasterFile] = useState<{ id: string; baseline: number; revision: number } | null>(null);
  const [reload, setReload] = useState(0);
  const [confirmApply, setConfirmApply] = useState(false);
  const [applyUploadVersion, setApplyUploadVersion] = useState('');
  const [appliedDate, setAppliedDate] = useState(() => {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  });
  const initialAppliedDate = useRef(appliedDate);
  const applyDirty = confirmApply && appliedDate !== initialAppliedDate.current;
  const choosing = useRef(false);
  useLayoutEffect(() => {
    const session = { active: true };
    fileSession.current = session;
    choosing.current = false;
    setFileBusy(false);
    setPendingPdf(null);
    setFileNotice('');
    setUpdatedMasterFile(null);
    return () => {
      session.active = false;
      if (pending.current) void window.resumeLibrary.releaseFile(pending.current.token).catch(() => undefined);
      pending.current = null;
    };
  }, [application.id]);
  const busy = Boolean(pendingPdf) || isDisabled || draftGuard.isBusy || tailorGuard.isBusy || draft.isMasterUnconfirmed || fileBusy || fileLoading || progress.isLoading || progress.isSaving;
  const canRecord = !busy && Boolean(tailored?.version) && !fileError && !props.recordingDisabled && !draftGuard.isDirty && !tailorGuard.isDirty && !progress.isDirty && !application.appliedDate;
  const hasText = Boolean(!draft.isMasterUnconfirmed && !draft.isLoadingMaster && !draft.selectionError && draft.baseCv?.content.trim());
  const fit = draft.fitAssessment;
  const lastFit = useRef(fit);
  useEffect(() => {
    if (fit !== lastFit.current) {
      if (fit?.status === 'assessed') {
        if (progress.markFitAssessed()) lastFit.current = fit;
      } else lastFit.current = fit;
    }
  }, [fit, progress.markFitAssessed]);
  const aiConnected = tailor.aiConnected === true;
  const aiDisconnected = tailor.aiConnected === false;
  useEffect(() => {
    props.onAiConnectionChange?.(application.id, tailor.aiConnected);
  }, [application.id, tailor.aiConnected, props.onAiConnectionChange]);
  useLayoutEffect(() => {
    onGuardChange({
      isBusy: Boolean(pendingPdf) || draftGuard.isBusy || tailorGuard.isBusy || fileBusy || fileLoading || progress.isLoading || progress.isSaving,
      isDirty: draftGuard.isDirty || tailorGuard.isDirty || applyDirty || progress.isDirty,
    });
  }, [draftGuard, tailorGuard, fileBusy, fileLoading, pendingPdf, applyDirty, progress.isLoading, progress.isSaving, progress.isDirty, onGuardChange]);
  useEffect(() => () => onGuardChange({ isBusy: false, isDirty: false }), [onGuardChange]);
  useEffect(() => {
    let active = true;
    setFileLoading(true);
    setFileError('');
    void window.resumeFiles.get({ slot: 'tailored', applicationId: application.id })
      .then(job => {
        if (!active) return;
        if (!job.ok) { setFileError(job.message); return; }
        setTailored(job.data);
      }).catch(() => { if (active) setFileError('Cannot load saved resume files. Retry to reconnect to local storage.'); })
      .finally(() => { if (active) setFileLoading(false); });
    return () => { active = false; };
  }, [application.id, reload]);
  async function choose(target: ResumeFileTarget): Promise<void> {
    if (target.slot !== 'tailored' || busy || choosing.current || fileError || pending.current) return;
    const session = fileSession.current;
    const expectedVersion = tailored?.version ?? null;
    choosing.current = true;
    setFileBusy(true);
    setSelectionError('');
    setFileNotice('');
    try {
      const result = await window.resumeFiles.choose(target, expectedVersion);
      if (!session.active || fileSession.current !== session) {
        if (result.ok && result.data.pending) void window.resumeLibrary.releaseFile(result.data.pending.token).catch(() => undefined);
        return;
      }
      if (!result.ok) { setSelectionError(result.message); setFileLoading(true); setReload(n => n + 1); return; }
      if (result.data.pending) {
        pending.current = { token: result.data.pending.token, applicationId: target.applicationId, expectedVersion };
        setPendingPdf(result.data.pending);
      } else if (!result.data.cancelled) setTailored(result.data.file);
    } catch {
      if (session.active && fileSession.current === session) {
        setSelectionError('The upload could not be confirmed. Reloading the saved file before continuing.');
        setFileLoading(true);
        setReload(n => n + 1);
      }
    } finally {
      if (session.active && fileSession.current === session) { choosing.current = false; setFileBusy(false); }
    }
  }
  function cancelPendingPdf(): void {
    if (pending.current) void window.resumeLibrary.releaseFile(pending.current.token).catch(() => undefined);
    pending.current = null;
    setPendingPdf(null);
    setFileLoading(true);
    setReload(n => n + 1);
  }
  async function acceptPdf(stage: StagedMasterFile): Promise<void> {
    const origin = pending.current;
    const session = fileSession.current;
    if (!origin || origin.token !== stage.token || origin.applicationId !== application.id) throw new Error('PDF destination changed');
    const result = await libraryPdfFilesClient.commitTailored(origin);
    if (!session.active || fileSession.current !== session) return;
    if (!result.ok) throw new PdfChoiceError(result.message, result.code === 'STORAGE');
    setTailored(result.data);
    setFileNotice('Tailored PDF saved. Only the uploaded file changed.');
    cancelPendingPdf();
  }
  function replacedPdf(replacement: LibraryFileReplacement): void {
    if (!fileSession.current.active) return;
    if (replacement.kind === 'tailored' && replacement.applicationId === application.id) setTailored(replacement.file);
    if (replacement.kind === 'master' && replacement.master.id === master?.id) {
      setUpdatedMasterFile({ id: master.id, baseline: master.revision, revision: replacement.master.revision });
    }
    setFileNotice('The selected saved PDF was replaced. Resume text, application links, dates, and statuses were kept.');
    cancelPendingPdf();
  }
  async function openPdf(request: OpenLibraryPdfRequest): Promise<void> {
    if (busy || choosing.current || pending.current) return;
    const session = fileSession.current;
    choosing.current = true;
    setFileBusy(true);
    setSelectionError('');
    try {
      const result = await libraryPdfFilesClient.open(request);
      if (!session.active || fileSession.current !== session) return;
      if (!result.ok) setSelectionError(result.message);
      else setFileNotice('Opened an original, unsanitized temporary copy in your default PDF viewer.');
    } catch {
      if (session.active && fileSession.current === session) setSelectionError('Cannot open this PDF. The saved file is unchanged.');
    } finally {
      if (session.active && fileSession.current === session) { choosing.current = false; setFileBusy(false); }
    }
  }
  async function openMasterPdf(): Promise<void> {
    if (!master) return;
    const revision = updatedMasterFile?.id === master.id && updatedMasterFile.baseline === master.revision ? updatedMasterFile.revision : master.revision;
    await openPdf({ kind: 'master', id: master.id, revision });
  }
  function beginApply(): void {
    if (!canRecord || confirmApply) return;
    const now = new Date();
    const date = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
    initialAppliedDate.current = date;
    setAppliedDate(date);
    setApplyUploadVersion(tailored?.version ?? '');
    setConfirmApply(true);
  }
  useLayoutEffect(() => {
    if (busy || progress.isSaving || !statusFocus.current) return;
    const control = statusFocus.current;
    statusFocus.current = null;
    if (!control.disabled && document.hasFocus()
      && (document.activeElement === document.body || document.activeElement === control)) control.focus();
  }, [busy, progress.isSaving]);
  function changeStatus(step: ResumeStep, value: string): void {
    statusFocus.current = document.activeElement instanceof HTMLSelectElement ? document.activeElement : null;
    progress.change(step, value);
  }
  function statusControl(step: ResumeStep, fallback: string): JSX.Element {
    return <ResumeStatusControl step={step} value={progress.values[step] ?? fallback} automaticValue={fallback} automatic={progress.values[step] == null}
      disabled={busy || draft.isLoading} loading={progress.isLoading || fileLoading || draft.isLoading}
      unavailable={Boolean(progress.loadError)} onChange={value => changeStatus(step, value)} />;
  }
  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'tailored' : event.key === 'End' ? 'fit' : tab === 'tailored' ? 'fit' : 'tailored';
    setTab(next);
    (next === 'tailored' ? tailoredTab : fitTab).current?.focus();
  }
  function assess(): void {
    if (!aiConnected) return;
    if (progress.isLoading || progress.isSaving || progress.loadError) return;
    setTab('fit');
    void draft.openFitConsent();
  }
  return <div className="resume-stage">
    <section className="resume-surface" aria-labelledby="resume-progress-heading">
      <h2 id="resume-progress-heading"><Icon name="pipeline" size={20} />Application progress</h2>
      <p>Choose a master resume, run fit assessment, tailor or upload your tailored resume, and apply.</p>
      {fileNotice && <p role="status">{fileNotice}</p>}
      {draft.notice && <div className="notice" role="status"><span>{draft.notice}</span><button type="button" className="secondary" onClick={draft.dismissNotice}>Dismiss</button></div>}
      {fileLoading && <p role="status">Loading saved resume files…</p>}
      {fileBusy && <p role="status">Choosing and saving resume…</p>}
      {selectionError && <div role="alert"><p>{selectionError}</p><button type="button" className="secondary" disabled={fileBusy || fileLoading} onClick={() => { setSelectionError(''); setReload(n => n + 1); }}>Reload saved files</button></div>}
      {(draft.isLoading || draft.isLoadingMaster) && <p role="status">Loading saved master text and draft…</p>}
      {draft.loadError && <div role="alert"><p>{draft.loadError}</p><button type="button" className="secondary" disabled={busy} onClick={() => void draft.load()}>Retry loading resume text</button></div>}
      {fileError && <div role="alert"><p>{fileError}</p><button type="button" className="secondary" disabled={fileBusy} onClick={() => setReload(n => n + 1)}>Retry loading files</button></div>}
      <p className="resume-status-help">Step statuses are your tracking labels. They do not upload files, run assessments, submit resumes, or change the pipeline stage.</p>
      {progress.isSaving && <p role="status">Saving status…</p>}
      {progress.loadError && <div role="alert"><p>{progress.loadError}</p><button type="button" className="secondary" disabled={busy} onClick={() => void progress.load()}>Retry loading statuses</button></div>}
      {progress.saveError && <div role="alert"><p>{progress.saveError}</p><div className="resume-actions"><button type="button" disabled={busy} onClick={progress.retry}>Retry status save</button><button type="button" className="secondary" disabled={busy} onClick={progress.discard}>Reload saved statuses</button></div></div>}
      <div className="resume-progress-grid">
        <ResumeProgressCard title="1. Master resume" status={master ? 'Selected' : 'Not selected'} statusControl={statusControl('master', master ? 'Selected' : 'Not selected')}>
          <MasterResumeSelector compact presenter={draft} disabled={busy || confirmApply} onOpenLibrary={props.onOpenBaseCv} onSelectMaster={selectMaster} />
          {master?.file && <p>{master.file.name}</p>}
          {master?.file && /\.pdf$/i.test(master.file.name) && <button type="button" className="secondary" disabled={busy} onClick={() => void openMasterPdf()}>Open PDF</button>}
        </ResumeProgressCard>
        <ResumeProgressCard title="2. Fit assessment" status={fit ? (fit.status === 'assessed' ? 'Assessed' : 'Insufficient information') : 'Not started'} statusControl={statusControl('fit', fit ? (fit.status === 'assessed' ? 'Assessed' : 'Insufficient information') : 'Not started')}>
          <p>{fit ? (fit.status === 'assessed' ? 'AI fit estimate: ' + fit.overallScore + '%' : 'Insufficient job information for an AI fit estimate.') : 'Compare selected master text with this job using AI.'}</p>
          <button type="button" className="secondary" disabled={!aiConnected || busy || !hasText || draft.isLoading || Boolean(draft.loadError) || Boolean(progress.loadError)} aria-describedby={aiDisconnected ? 'resume-fit-card-disconnected' : undefined} onClick={assess}><Icon name="assessment" />{fit ? 'Re-run fit assessment' : 'Run fit assessment'}</button>
          {aiDisconnected && <p id="resume-fit-card-disconnected" className="resume-fit-disconnected-hint">AI disconnected — connect a model in Settings to re-run</p>}
        </ResumeProgressCard>
        <ResumeProgressCard title="3. Tailored resume" status={tailored || tailor.hasSavedTailored ? 'Uploaded' : 'Not started'} statusControl={statusControl('tailored', tailored || tailor.hasSavedTailored ? 'Uploaded' : 'Not started')}>
          <p>{tailored?.name ?? (tailor.hasSavedTailored ? 'Tailored resume draft saved' : 'No tailored file uploaded yet')}</p>
          {tailored?.version && /\.pdf$/i.test(tailored.name) && <button type="button" className="secondary" disabled={busy || Boolean(fileError)} onClick={() => void openPdf({ kind: 'tailored', applicationId: application.id, version: tailored.version! })}>Open PDF</button>}
          <button type="button" className="secondary" disabled={busy || Boolean(fileError)} onClick={() => void choose({ slot: 'tailored', applicationId: application.id })}><Icon name={tailored ? 'replace' : 'upload'} />{tailored ? 'Replace tailored file' : 'Upload tailored'}</button>
        </ResumeProgressCard>
        <ResumeProgressCard title="4. Apply resume" status={application.appliedDate ? 'Applied' : 'Not applied'} statusControl={statusControl('apply', application.appliedDate ? 'Applied' : 'Not applied')}>
          <p>{application.appliedDate ? 'Applied on ' + application.appliedDate : 'Submit externally, then record the date here.'}</p>
          <button type="button" disabled={!canRecord || confirmApply} title="Record a submission completed outside this app" onClick={beginApply}><Icon name="check" />Apply tailored resume</button>
        </ResumeProgressCard>
      </div>
      {confirmApply && <form className="resume-apply-confirm" onSubmit={event => { event.preventDefault(); if (canRecord && appliedDate && tailored?.version === applyUploadVersion) void props.onRecordApplied(appliedDate, applyUploadVersion).then(saved => {
        if (saved) setConfirmApply(false);
        else { setFileLoading(true); setReload(n => n + 1); }
      }); }}>
        <p>This records an application you already submitted. It does not send a resume, contact an employer, or move the pipeline stage.</p>
        {!fileLoading && tailored?.version && tailored.version !== applyUploadVersion && <div role="alert"><p>The saved tailored upload changed. Your date is retained. Review the current file before confirming again.</p><button type="button" className="secondary" disabled={busy} onClick={() => setApplyUploadVersion(tailored.version ?? '')}>Use current upload: {tailored.name}</button></div>}
        <label>Applied date<input type="date" required value={appliedDate} disabled={busy} onChange={event => setAppliedDate(event.target.value)} /></label>
        <div className="resume-actions"><button type="button" className="secondary" disabled={busy} onClick={() => setConfirmApply(false)}>Cancel</button><button type="submit" disabled={!canRecord || tailored?.version !== applyUploadVersion}><Icon name="check" />Confirm applied</button></div>
      </form>}
    </section>
    <section className="resume-surface resume-workspace" aria-label="Resume tailoring workspace">
      <div className="resume-tabs" role="tablist" aria-label="Resume workspace sections">
        <button ref={tailoredTab} type="button" role="tab" id="resume-tab-tailored" aria-controls="resume-panel-tailored" tabIndex={tab === 'tailored' ? 0 : -1} onKeyDown={handleTabKey} className={tab === 'tailored' ? 'is-current' : 'secondary'} aria-selected={tab === 'tailored'} onClick={() => setTab('tailored')}><Icon name="sparkles" />Tailor Resume</button>
        <button ref={fitTab} type="button" role="tab" id="resume-tab-fit" aria-controls="resume-panel-fit" tabIndex={tab === 'fit' ? 0 : -1} onKeyDown={handleTabKey} className={tab === 'fit' ? 'is-current' : 'secondary'} aria-selected={tab === 'fit'} onClick={() => setTab('fit')}><Icon name="assessment" />Fit assessment</button>
      </div>
      <div id="resume-panel-tailored" role="tabpanel" aria-labelledby="resume-tab-tailored" tabIndex={0} hidden={tab !== 'tailored'}>
        <TailorResumePanel presenter={tailor} isDisabled={busy || Boolean(draft.loadError)} onOpenAiSettings={props.onOpenAiSettings} />
      </div>
      <div id="resume-panel-fit" role="tabpanel" aria-labelledby="resume-tab-fit" tabIndex={0} hidden={tab !== 'fit'}>
        <div className="resume-fit-workspace">
            <div className="resume-fit-toolbar">
              <div>
                <p><strong>Selected master:</strong> {master?.title ?? 'None selected'}</p>
                <p>Review editable assessment inputs loaded from the selected master. The model compares submitted evidence only.</p>
              </div>
              <button type="button" className="secondary" disabled={!aiConnected || busy || !hasText || draft.isLoading || Boolean(draft.loadError) || Boolean(progress.loadError)} aria-describedby={aiDisconnected ? 'resume-fit-workspace-disconnected' : undefined} onClick={assess}>{fit ? 'Re-run fit assessment' : 'Run fit assessment'}</button>
            </div>
            {aiDisconnected && <p id="resume-fit-workspace-disconnected" className="resume-fit-disconnected-hint">AI disconnected — connect a model in Settings to re-run</p>}
            {draft.fitError && (
              <div role="alert">
                <p>{draft.fitError}</p>
                {fit && <p>Showing the previous result for the unchanged context.</p>}
              </div>
            )}
            {draft.isAssessingFit && (
              <div className="resume-fit-running" role="status">
                <p>Assessing fit with AI…</p>
                <button type="button" className="secondary" onClick={draft.cancelFitAssessment}>Cancel</button>
              </div>
            )}
            {draft.fitInputSummary && <p className="notice" role="status">{draft.fitInputSummary}</p>}
            {fit ? (
              <FitAssessmentResults assessment={fit} />
            ) : !draft.isAssessingFit ? (
              <p>{hasText ? 'Run an assessment with saved job text to see an AI estimate.' : 'Select a master resume with reviewed text first.'}</p>
            ) : null}
        </div>
      </div>
    </section>
    <ApplicationJobReference application={application} disabled={busy} onEdit={props.onEdit} onDelete={props.onDelete} />
    {draft.isFitConsentOpen && draft.fitConsentPreview && (
      <FitAssessmentConsentDialog
        preview={draft.fitConsentPreview}
        options={draft.fitConsentOptions}
            resumeText={draft.fitInputText}
            focusInstructions={draft.fitFocusInstructions}
            error={draft.fitError}
            onChangeText={draft.setFitInputText}
            onChangeFocus={draft.setFitFocusInstructions}
        isSending={draft.isAssessingFit}
        onSetOption={draft.setFitConsentOption}
        onCancel={draft.closeFitConsent}
        onConfirm={() => { void draft.executeFitAssessment(); }}
      />
    )}
    {pendingMasterChange && <UnsavedChangesDialog
      onKeepEditing={() => setPendingMasterChange(null)}
      onDiscard={() => { const id = pendingMasterChange.id; setPendingMasterChange(null); tailor.reset(); void draft.selectMaster(id); }}
    />}
    {pendingPdf && <LibraryPdfConflictDialog key={pendingPdf.token} stage={pendingPdf}
      currentOwner={pending.current?.expectedVersion ? { kind: 'tailored', applicationId: application.id, version: pending.current.expectedVersion } : null}
      onAccept={acceptPdf} onReplaced={replacedPdf} onCancel={cancelPendingPdf} />}
  </div>;
}
