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
import { CvDraftContent } from './CvDraftPanel';
import { MasterResumeSelector } from './MasterResumeSelector';
import './resumeStage.css';

interface Props {
  application: Application;
  isDisabled: boolean;
  recordingDisabled: boolean;
  onGuardChange: (guard: ActivityGuard) => void;
  onOpenBaseCv: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRecordApplied: (date: string, version: string) => Promise<boolean>;
}
export function ResumeProgressCard({ title, status, children, icon, statusControl }: {
  title: string; status: string; children: ReactNode; icon?: IconName; statusControl?: ReactNode;
}): JSX.Element {
  return <section className="resume-progress-card"><header><h3>{icon && <span className="resume-step-icon"><Icon name={icon} size={20} /></span>}<span>{title}</span></h3>{statusControl ?? <span className="badge">{status}</span>}</header>{children}</section>;
}
export function ResumeStageDetails(props: Props): JSX.Element {
  const { application, isDisabled, onGuardChange } = props;
  const [draftGuard, setDraftGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const draft = useCvDraftPresenter(application, setDraftGuard);
  const progress = useResumeProgressPresenter(application.id);
  const tailoredTab = useRef<HTMLButtonElement>(null);
  const fitTab = useRef<HTMLButtonElement>(null);
  const statusFocus = useRef<HTMLSelectElement | null>(null);
  const [tab, setTab] = useState<'tailored' | 'fit'>('tailored');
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
  const [completed, setCompleted] = useState<string[]>([]);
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
  const busy = Boolean(pendingPdf) || isDisabled || draftGuard.isBusy || draft.isMasterUnconfirmed || fileBusy || fileLoading || progress.isLoading || progress.isSaving;
  const canRecord = !busy && Boolean(tailored?.version) && !fileError && !props.recordingDisabled && !draftGuard.isDirty && !progress.isDirty && !application.appliedDate;
  const hasText = Boolean(!draft.isMasterUnconfirmed && !draft.isLoadingMaster && !draft.selectionError && draft.baseCv?.content.trim());
  const fit = draft.fitAssessment;
  useLayoutEffect(() => {
    onGuardChange({ isBusy: Boolean(pendingPdf) || draftGuard.isBusy || fileBusy || fileLoading || progress.isLoading || progress.isSaving, isDirty: draftGuard.isDirty || applyDirty || progress.isDirty });
  }, [draftGuard, fileBusy, fileLoading, pendingPdf, applyDirty, progress.isLoading, progress.isSaving, progress.isDirty, onGuardChange]);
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
  function assess(): void { draft.runFitAssessment(); setCompleted([]); setTab('fit'); }
  useEffect(() => { setCompleted([]); }, [master?.id, master?.revision]);
  const metadata = [
    ['Employment type', application.employmentType], ['Company type', application.companyType],
    ['Source', application.submissionRoute], ['Saved date', application.createdAt.slice(0, 10)],
    ['Application link', application.applicationLink], ['Location category', application.locationCategory],
    ['Location', application.location], ['Work mode', application.workMode],
    ['Required languages', application.requiredLanguages.join(', ')], ['Applied date', application.appliedDate],
  ];
  return <div className="resume-stage">
    <section className="resume-surface" aria-labelledby="resume-progress-heading">
      <h2 id="resume-progress-heading"><Icon name="pipeline" size={20} />Application progress</h2>
      <p>Choose a master resume, assess fit, tailor your file, and record your application.</p>
      {fileNotice && <p role="status">{fileNotice}</p>}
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
        <ResumeProgressCard icon="file" title="1. Master resume" status={master ? 'Selected' : 'Not selected'} statusControl={statusControl('master', master ? 'Selected' : 'Not selected')}>
          <p>{master?.title ?? 'No master resume selected'}</p>
          {master?.file && <p>{master.file.name}</p>}
          {master?.file && /\.pdf$/i.test(master.file.name) && <button type="button" className="secondary" disabled={busy} onClick={() => void openMasterPdf()}>Open PDF</button>}
          <MasterResumeSelector presenter={draft} disabled={busy || confirmApply} onOpenLibrary={props.onOpenBaseCv} />
        </ResumeProgressCard>
        <ResumeProgressCard icon="assessment" title="2. Fit assessment" status={fit && fit.totalTerms > 0 ? 'Assessed' : 'Not started'} statusControl={statusControl('fit', fit && fit.totalTerms > 0 ? 'Assessed' : 'Not started')}>
          <p>{fit && fit.totalTerms > 0 ? fit.scorePercent + '% local keyword match' : 'Compare saved master text with this job.'}</p>
          <button type="button" className="secondary" disabled={busy || !hasText || draft.isLoading || Boolean(draft.loadError)} onClick={assess}><Icon name="assessment" />Open fit assessment</button>
        </ResumeProgressCard>
        <ResumeProgressCard icon="upload" title="3. Tailored resume" status={tailored ? 'Uploaded' : 'Not started'} statusControl={statusControl('tailored', tailored ? 'Uploaded' : 'Not started')}>
          <p>{tailored?.name ?? 'No tailored file uploaded yet'}</p>
          {tailored?.version && /\.pdf$/i.test(tailored.name) && <button type="button" className="secondary" disabled={busy || Boolean(fileError)} onClick={() => void openPdf({ kind: 'tailored', applicationId: application.id, version: tailored.version! })}>Open PDF</button>}
          <button type="button" className="secondary" disabled={busy || Boolean(fileError)} onClick={() => void choose({ slot: 'tailored', applicationId: application.id })}><Icon name={tailored ? 'replace' : 'upload'} />{tailored ? 'Replace tailored file' : 'Upload tailored'}</button>
        </ResumeProgressCard>
        <ResumeProgressCard icon="check" title="4. Apply resume" status={application.appliedDate ? 'Applied' : 'Not applied'} statusControl={statusControl('apply', application.appliedDate ? 'Applied' : 'Not applied')}>
          <p>{application.appliedDate ? 'Applied on ' + application.appliedDate : 'Submit externally, then record the date here.'}</p>
          <button type="button" disabled={!canRecord || confirmApply} onClick={beginApply}><Icon name="check" />Record as applied</button>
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
        <button ref={tailoredTab} type="button" role="tab" id="resume-tab-tailored" aria-controls="resume-panel-tailored" tabIndex={tab === 'tailored' ? 0 : -1} onKeyDown={handleTabKey} className={tab === 'tailored' ? 'is-current' : 'secondary'} aria-selected={tab === 'tailored'} onClick={() => setTab('tailored')}><Icon name="upload" />Tailored resume upload</button>
        <button ref={fitTab} type="button" role="tab" id="resume-tab-fit" aria-controls="resume-panel-fit" tabIndex={tab === 'fit' ? 0 : -1} onKeyDown={handleTabKey} className={tab === 'fit' ? 'is-current' : 'secondary'} aria-selected={tab === 'fit'} onClick={() => setTab('fit')}><Icon name="assessment" />Fit assessment</button>
      </div>
      <div id="resume-panel-tailored" role="tabpanel" aria-labelledby="resume-tab-tailored" tabIndex={0} hidden={tab !== 'tailored'}>
        <div className="resume-tailoring-grid">
          <section aria-labelledby="resume-checklist-heading"><h3 id="resume-checklist-heading"><Icon name="checklist" />Tailoring checklist</h3><p>Suggestions come from local keyword matching, not AI. Add evidence only where accurate. Checklist ticks last for this visit.</p>
            {!fit ? <p>Run a fit assessment to identify terms to review.</p> : fit.totalTerms === 0 ? <p>Add job text before assessing fit.</p> : fit.missingTerms.length === 0 ? <p>No missing terms in this assessment. Review the resume for accuracy before applying.</p> : <ul className="resume-checklist">{fit.missingTerms.map(term => <li key={term}><label><input type="checkbox" checked={completed.includes(term)} onChange={event => setCompleted(old => event.target.checked ? [...old, term] : old.filter(t => t !== term))} /><span>Review evidence for “{term}”</span></label></li>)}</ul>}
          </section>
          <section aria-labelledby="resume-upload-heading"><h3 id="resume-upload-heading"><Icon name="upload" />Upload tailored resume</h3><p>Stored locally for this application. Open PDF uses an original, unsanitized temporary copy in your default viewer outside the app. Copies are removed on app exit when possible.</p><div className="resume-upload-zone"><span className="resume-upload-emblem"><Icon name="upload" size={24} /></span><strong>Upload your tailored resume file</strong><p>PDF, DOC, or DOCX tailored externally for this role. Maximum 8 MiB.</p><button type="button" disabled={busy || Boolean(fileError)} onClick={() => void choose({ slot: 'tailored', applicationId: application.id })}><Icon name="folder" />Choose tailored file</button></div><div className="resume-upload-summary"><span className="resume-file-label"><Icon name="file" />{tailored ? tailored.name + ' · ' + Math.ceil(tailored.size / 1024) + ' KiB' : 'No tailored file uploaded yet'}</span>{tailored && <button type="button" className="secondary" disabled={busy || Boolean(fileError)} onClick={() => void choose({ slot: 'tailored', applicationId: application.id })}><Icon name="replace" />Replace</button>}</div></section>
        </div>
      </div>
      <div id="resume-panel-fit" role="tabpanel" aria-labelledby="resume-tab-fit" tabIndex={0} hidden={tab !== 'fit'}>
        <h3><Icon name="assessment" />Local keyword fit assessment</h3><p>Uses the saved master resume text, not uploaded file contents. This is not an AI evaluation or a hiring probability. PDF/DOC/DOCX files are stored unchanged and are not parsed.</p>
        {!hasText && <p>Select a master with reviewed text, or add reviewed text in the resume library, before assessing fit.</p>}
        <button type="button" disabled={busy || !hasText || draft.isLoading || Boolean(draft.loadError)} onClick={assess}><Icon name="assessment" />Run assessment</button>
        {fit && (fit.totalTerms === 0 ? <p>Not enough job text to calculate overlap.</p> : <div className="resume-fit-results"><strong>{fit.scorePercent}% keyword overlap across {fit.totalTerms} job terms</strong><p>Matched terms (up to 20): {fit.matchedTerms.join(', ') || 'None'}</p><p>Terms to review (up to 20): {fit.missingTerms.join(', ') || 'None'}</p></div>)}
      </div>
      <details className="resume-text-draft" open={draft.isEditing || undefined}><summary><span className="icon-label"><Icon name="edit" />Optional text draft editor</span></summary><CvDraftContent showMasterSelector={false} application={application} isDisabled={isDisabled || fileBusy || Boolean(pendingPdf)} onGuardChange={setDraftGuard} onOpenBaseCv={props.onOpenBaseCv} presenter={draft} /></details>
    </section>
    <section className="resume-surface" aria-labelledby="resume-job-heading"><header className="resume-section-heading"><div><h2 id="resume-job-heading"><Icon name="briefcase" size={20} />Job details</h2><p>Reference the saved posting and requirements while tailoring or preparing.</p></div><div className="resume-actions">{application.location && <span className="badge"><Icon name="pin" size={16} />{application.location}{application.workMode ? ' · ' + application.workMode : ''}</span>}<button type="button" className="secondary" disabled={busy} onClick={props.onEdit}><Icon name="edit" />Edit application</button><button type="button" className="secondary danger" disabled={busy} onClick={props.onDelete}><Icon name="trash" />Delete</button></div></header>
      <div className="resume-job-grid"><div><h3><Icon name="file" />Role summary</h3><p className="resume-job-text">{application.jobDescription || 'No job description saved.'}</p><h3><Icon name="checklist" />Key requirements</h3><p className="resume-job-text">{application.positionRequirement || 'No position requirements saved.'}</p></div><dl className="resume-posting-metadata">{metadata.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || 'Not specified'}</dd></div>)}</dl></div>
    </section>
    {pendingPdf && <LibraryPdfConflictDialog key={pendingPdf.token} stage={pendingPdf}
      currentOwner={pending.current?.expectedVersion ? { kind: 'tailored', applicationId: application.id, version: pending.current.expectedVersion } : null}
      onAccept={acceptPdf} onReplaced={replacedPdf} onCancel={cancelPendingPdf} />}
  </div>;
}
