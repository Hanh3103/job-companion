import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type JSX,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { Application } from '../../../../shared/contracts/application';
import type { ResumeStep } from '../../../../shared/contracts/resumeProgress';
import type { ResumeFile, ResumeFileTarget } from '../../../../shared/contracts/resumeFiles';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { Icon, type IconName } from '../../../components/ui/Icon';
import type { CvFitAssessment } from '../models/cvFitAssessment';
import { useCvDraftPresenter } from '../presenters/useCvDraftPresenter';
import { useResumeProgressPresenter } from '../presenters/useResumeProgressPresenter';
import { CvDraftContent } from './CvDraftPanel';
import { ResumeStatusControl } from './ResumeStatusControl';
import './resumeStage.css';

interface ResumeStageDetailsProps {
  application: Application;
  isDisabled: boolean;
  recordingDisabled: boolean;
  onGuardChange: (guard: ActivityGuard) => void;
  onOpenBaseCv: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onRecordApplied: (date: string) => Promise<boolean>;
}

interface ResumeProgressCardProps {
  title: string;
  status: string;
  children: ReactNode;
  icon?: IconName;
  statusControl?: ReactNode;
}

interface ResumeTailoringPanelProps {
  fitAssessment: CvFitAssessment | null;
  completedTerms: string[];
  tailoredFile: ResumeFile | null;
  isActionDisabled: boolean;
  onToggleTerm: (term: string, isChecked: boolean) => void;
  onChooseTailored: () => void;
}

interface ResumeFitPanelProps {
  fitAssessment: CvFitAssessment | null;
  hasMasterText: boolean;
  isAssessDisabled: boolean;
  onAssess: () => void;
}

interface ResumeJobDetailsSectionProps {
  application: Application;
  metadata: Array<[string, string]>;
  isBusy: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

function formatDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getFileSizeLabel(file: ResumeFile): string {
  return `${Math.ceil(file.size / 1024)} KiB`;
}

export function ResumeProgressCard({
  title,
  status,
  children,
  icon,
  statusControl,
}: ResumeProgressCardProps): JSX.Element {
  return (
    <section className="resume-progress-card">
      <header>
        <h3>
          {icon && (
            <span className="resume-step-icon">
              <Icon name={icon} size={20} />
            </span>
          )}
          <span>{title}</span>
        </h3>
        {statusControl ?? <span className="badge">{status}</span>}
      </header>
      {children}
    </section>
  );
}

function ResumeTailoringPanel({
  fitAssessment,
  completedTerms,
  tailoredFile,
  isActionDisabled,
  onToggleTerm,
  onChooseTailored,
}: ResumeTailoringPanelProps): JSX.Element {
  let checklistContent: JSX.Element;

  if (!fitAssessment) {
    checklistContent = <p>Run a fit assessment to identify terms to review.</p>;
  } else if (fitAssessment.totalTerms === 0) {
    checklistContent = <p>Add job text before assessing fit.</p>;
  } else if (fitAssessment.missingTerms.length === 0) {
    checklistContent = (
      <p>No missing terms in this assessment. Review the resume for accuracy before applying.</p>
    );
  } else {
    checklistContent = (
      <ul className="resume-checklist">
        {fitAssessment.missingTerms.map((term) => (
          <li key={term}>
            <label>
              <input
                type="checkbox"
                checked={completedTerms.includes(term)}
                onChange={(event) => onToggleTerm(term, event.target.checked)}
              />
              <span>Review evidence for “{term}”</span>
            </label>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="resume-tailoring-grid">
      <section aria-labelledby="resume-checklist-heading">
        <h3 id="resume-checklist-heading">
          <Icon name="checklist" />
          Tailoring checklist
        </h3>
        <p>
          Suggestions come from local keyword matching, not AI. Add evidence only where accurate.
          Checklist ticks last for this visit.
        </p>
        {checklistContent}
      </section>
      <section aria-labelledby="resume-upload-heading">
        <h3 id="resume-upload-heading">
          <Icon name="upload" />
          Upload tailored resume
        </h3>
        <p>Stored locally for this application</p>
        <div className="resume-upload-zone">
          <span className="resume-upload-emblem">
            <Icon name="upload" size={24} />
          </span>
          <strong>Upload your tailored resume file</strong>
          <p>PDF, DOC, or DOCX tailored externally for this role. Maximum 8 MiB.</p>
          <button
            type="button"
            disabled={isActionDisabled}
            onClick={onChooseTailored}
          >
            <Icon name="folder" />
            Choose tailored file
          </button>
        </div>
        <div className="resume-upload-summary">
          <span className="resume-file-label">
            <Icon name="file" />
            {tailoredFile
              ? `${tailoredFile.name} · ${getFileSizeLabel(tailoredFile)}`
              : 'No tailored file uploaded yet'}
          </span>
          {tailoredFile && (
            <button
              type="button"
              className="secondary"
              disabled={isActionDisabled}
              onClick={onChooseTailored}
            >
              <Icon name="replace" />
              Replace
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

function ResumeFitPanel({
  fitAssessment,
  hasMasterText,
  isAssessDisabled,
  onAssess,
}: ResumeFitPanelProps): JSX.Element {
  return (
    <>
      <h3>
        <Icon name="assessment" />
        Local keyword fit assessment
      </h3>
      <p>
        Uses the saved master resume text, not uploaded file contents. This is not an AI evaluation
        or a hiring probability. PDF/DOC/DOCX files are stored unchanged and are not parsed.
      </p>
      {!hasMasterText && (
        <p>Add master resume text using “Edit master text” before assessing fit.</p>
      )}
      <button
        type="button"
        disabled={isAssessDisabled}
        onClick={onAssess}
      >
        <Icon name="assessment" />
        Run assessment
      </button>
      {fitAssessment && (fitAssessment.totalTerms === 0 ? (
        <p>Not enough job text to calculate overlap.</p>
      ) : (
        <div className="resume-fit-results">
          <strong>
            {fitAssessment.scorePercent}% keyword overlap across {fitAssessment.totalTerms} job terms
          </strong>
          <p>
            Matched terms (up to 20): {fitAssessment.matchedTerms.join(', ') || 'None'}
          </p>
          <p>
            Terms to review (up to 20): {fitAssessment.missingTerms.join(', ') || 'None'}
          </p>
        </div>
      ))}
    </>
  );
}

function ResumeJobDetailsSection({
  application,
  metadata,
  isBusy,
  onEdit,
  onDelete,
}: ResumeJobDetailsSectionProps): JSX.Element {
  const locationBadgeText = application.workMode
    ? `${application.location} · ${application.workMode}`
    : application.location;

  return (
    <section className="resume-surface" aria-labelledby="resume-job-heading">
      <header className="resume-section-heading">
        <div>
          <h2 id="resume-job-heading">
            <Icon name="briefcase" size={20} />
            Job details
          </h2>
          <p>Reference the saved posting and requirements while tailoring or preparing.</p>
        </div>
        <div className="resume-actions">
          {application.location && (
            <span className="badge">
              <Icon name="pin" size={16} />
              {locationBadgeText}
            </span>
          )}
          <button
            type="button"
            className="secondary"
            disabled={isBusy}
            onClick={onEdit}
          >
            <Icon name="edit" />
            Edit application
          </button>
          <button
            type="button"
            className="secondary danger"
            disabled={isBusy}
            onClick={onDelete}
          >
            <Icon name="trash" />
            Delete
          </button>
        </div>
      </header>
      <div className="resume-job-grid">
        <div>
          <h3>
            <Icon name="file" />
            Role summary
          </h3>
          <p className="resume-job-text">
            {application.jobDescription || 'No job description saved.'}
          </p>
          <h3>
            <Icon name="checklist" />
            Key requirements
          </h3>
          <p className="resume-job-text">
            {application.positionRequirement || 'No position requirements saved.'}
          </p>
        </div>
        <dl className="resume-posting-metadata">
          {metadata.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || 'Not specified'}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function ResumeStageDetails({
  application,
  isDisabled,
  recordingDisabled,
  onGuardChange,
  onOpenBaseCv,
  onEdit,
  onDelete,
  onRecordApplied,
}: ResumeStageDetailsProps): JSX.Element {
  const [draftGuard, setDraftGuard] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const draft = useCvDraftPresenter(application, setDraftGuard);
  const progress = useResumeProgressPresenter(application.id);
  const tailoredTab = useRef<HTMLButtonElement>(null);
  const fitTab = useRef<HTMLButtonElement>(null);
  const statusFocus = useRef<HTMLSelectElement | null>(null);
  const isChoosingFile = useRef(false);
  const [tab, setTab] = useState<'tailored' | 'fit'>('tailored');
  const [masterFile, setMasterFile] = useState<ResumeFile | null>(null);
  const [tailoredFile, setTailoredFile] = useState<ResumeFile | null>(null);
  const [isFileBusy, setIsFileBusy] = useState(false);
  const [isFileLoading, setIsFileLoading] = useState(true);
  const [fileError, setFileError] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [completedTerms, setCompletedTerms] = useState<string[]>([]);
  const [isConfirmingApply, setIsConfirmingApply] = useState(false);
  const [appliedDate, setAppliedDate] = useState(() => formatDateInput(new Date()));
  const initialAppliedDate = useRef(appliedDate);
  const isApplyDirty = isConfirmingApply && appliedDate !== initialAppliedDate.current;
  const isBusy = isDisabled || draftGuard.isBusy || isFileBusy || isFileLoading
    || progress.isLoading || progress.isSaving;
  const canRecordApplied = !isBusy && Boolean(tailoredFile) && !fileError && !recordingDisabled
    && !draftGuard.isDirty && !progress.isDirty && !application.appliedDate;
  const hasMasterText = Boolean(draft.baseCv?.content.trim());
  const fitAssessment = draft.fitAssessment;

  const masterStatus = masterFile || hasMasterText ? 'Selected' : 'Not selected';
  const fitStatus = fitAssessment && fitAssessment.totalTerms > 0 ? 'Assessed' : 'Not started';
  const tailoredStatus = tailoredFile ? 'Uploaded' : 'Not started';
  const applyStatus = application.appliedDate ? 'Applied' : 'Not applied';

  useLayoutEffect(() => {
    onGuardChange({
      isBusy: draftGuard.isBusy || isFileBusy || isFileLoading || progress.isLoading || progress.isSaving,
      isDirty: draftGuard.isDirty || isApplyDirty || progress.isDirty,
    });
  }, [
    draftGuard,
    isFileBusy,
    isFileLoading,
    isApplyDirty,
    progress.isLoading,
    progress.isSaving,
    progress.isDirty,
    onGuardChange,
  ]);

  useEffect(() => () => {
    onGuardChange({ isBusy: false, isDirty: false });
  }, [onGuardChange]);

  useEffect(() => {
    let isActive = true;

    setIsFileLoading(true);
    setFileError('');

    void Promise.all([
      window.resumeFiles.get({ slot: 'master' }),
      window.resumeFiles.get({ slot: 'tailored', applicationId: application.id }),
    ])
      .then(([masterResult, tailoredResult]) => {
        if (!isActive) return;

        if (!masterResult.ok) {
          setFileError(masterResult.message);
          return;
        }

        if (!tailoredResult.ok) {
          setFileError(tailoredResult.message);
          return;
        }

        setMasterFile(masterResult.data);
        setTailoredFile(tailoredResult.data);
      })
      .catch(() => {
        if (isActive) {
          setFileError('Cannot load saved resume files. Retry to reconnect to local storage.');
        }
      })
      .finally(() => {
        if (isActive) setIsFileLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [application.id, reloadKey]);

  useLayoutEffect(() => {
    if (isBusy || progress.isSaving || !statusFocus.current) return;

    const control = statusFocus.current;
    statusFocus.current = null;

    const shouldRestoreFocus = document.hasFocus()
      && (document.activeElement === document.body || document.activeElement === control);

    if (!control.disabled && shouldRestoreFocus) {
      control.focus();
    }
  }, [isBusy, progress.isSaving]);

  async function handleChooseResume(target: ResumeFileTarget): Promise<void> {
    if (isBusy || isChoosingFile.current || fileError) return;

    isChoosingFile.current = true;
    setIsFileBusy(true);
    setSelectionError('');

    try {
      const result = await window.resumeFiles.choose(target);

      if (!result.ok) {
        setSelectionError(result.message);
        return;
      }

      if (result.data.cancelled) return;

      if (target.slot === 'master') {
        setMasterFile(result.data.file);
      } else {
        setTailoredFile(result.data.file);
      }
    } catch {
      setSelectionError('Cannot save this resume. The previous file is unchanged.');
    } finally {
      isChoosingFile.current = false;
      setIsFileBusy(false);
    }
  }

  function handleBeginApply(): void {
    if (!canRecordApplied || isConfirmingApply) return;

    const date = formatDateInput(new Date());
    initialAppliedDate.current = date;
    setAppliedDate(date);
    setIsConfirmingApply(true);
  }

  function handleConfirmApplied(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();

    if (!canRecordApplied || !appliedDate) return;

    void onRecordApplied(appliedDate).then((saved) => {
      if (saved) setIsConfirmingApply(false);
    });
  }

  function handleStatusChange(step: ResumeStep, value: string): void {
    statusFocus.current = document.activeElement instanceof HTMLSelectElement
      ? document.activeElement
      : null;
    progress.change(step, value);
  }

  function renderStatusControl(step: ResumeStep, automaticValue: string): JSX.Element {
    return (
      <ResumeStatusControl
        step={step}
        value={progress.values[step] ?? automaticValue}
        automaticValue={automaticValue}
        automatic={progress.values[step] == null}
        disabled={isBusy || draft.isLoading}
        loading={progress.isLoading || isFileLoading || draft.isLoading}
        unavailable={Boolean(progress.loadError)}
        onChange={(value) => handleStatusChange(step, value)}
      />
    );
  }

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;

    event.preventDefault();

    let nextTab: 'tailored' | 'fit';
    if (event.key === 'Home') {
      nextTab = 'tailored';
    } else if (event.key === 'End') {
      nextTab = 'fit';
    } else {
      nextTab = tab === 'tailored' ? 'fit' : 'tailored';
    }

    setTab(nextTab);
    (nextTab === 'tailored' ? tailoredTab : fitTab).current?.focus();
  }

  function handleAssess(): void {
    draft.runFitAssessment();
    setCompletedTerms([]);
    setTab('fit');
  }

  function handleToggleTerm(term: string, isChecked: boolean): void {
    setCompletedTerms((previous) => (
      isChecked ? [...previous, term] : previous.filter((item) => item !== term)
    ));
  }

  function handleChooseTailored(): void {
    void handleChooseResume({ slot: 'tailored', applicationId: application.id });
  }

  const metadata: Array<[string, string]> = [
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
  const isFitActionDisabled = isBusy || !hasMasterText || draft.isLoading
    || Boolean(draft.loadError);
  const isFileActionDisabled = isBusy || Boolean(fileError);

  return (
    <div className="resume-stage">
      <section className="resume-surface" aria-labelledby="resume-progress-heading">
        <h2 id="resume-progress-heading">
          <Icon name="pipeline" size={20} />
          Application progress
        </h2>
        <p>Choose a master resume, assess fit, tailor your file, and record your application.</p>
        {isFileLoading && <p role="status">Loading saved resume files…</p>}
        {isFileBusy && <p role="status">Choosing and saving resume…</p>}
        {selectionError && <p role="alert">{selectionError}</p>}
        {draft.isLoading && <p role="status">Loading saved master text and draft…</p>}
        {draft.loadError && (
          <div role="alert">
            <p>{draft.loadError}</p>
            <button
              type="button"
              className="secondary"
              disabled={isBusy}
              onClick={() => void draft.load()}
            >
              Retry loading resume text
            </button>
          </div>
        )}
        {fileError && (
          <div role="alert">
            <p>{fileError}</p>
            <button
              type="button"
              className="secondary"
              disabled={isFileBusy}
              onClick={() => setReloadKey((current) => current + 1)}
            >
              Retry loading files
            </button>
          </div>
        )}
        <p className="resume-status-help">
          Step statuses are your tracking labels. They do not upload files, run assessments,
          submit resumes, or change the pipeline stage.
        </p>
        {progress.isSaving && <p role="status">Saving status…</p>}
        {progress.loadError && (
          <div role="alert">
            <p>{progress.loadError}</p>
            <button
              type="button"
              className="secondary"
              disabled={isBusy}
              onClick={() => void progress.load()}
            >
              Retry loading statuses
            </button>
          </div>
        )}
        {progress.saveError && (
          <div role="alert">
            <p>{progress.saveError}</p>
            <div className="resume-actions">
              <button type="button" disabled={isBusy} onClick={progress.retry}>
                Retry status save
              </button>
              <button
                type="button"
                className="secondary"
                disabled={isBusy}
                onClick={progress.discard}
              >
                Reload saved statuses
              </button>
            </div>
          </div>
        )}
        <div className="resume-progress-grid">
          <ResumeProgressCard
            icon="file"
            title="1. Master resume"
            status={masterStatus}
            statusControl={renderStatusControl('master', masterStatus)}
          >
            <p>
              {masterFile?.name ?? (hasMasterText
                ? 'Current master resume text'
                : 'No master resume selected')}
            </p>
            <div className="resume-actions">
              <button
                type="button"
                className="secondary"
                disabled={isFileActionDisabled}
                onClick={() => void handleChooseResume({ slot: 'master' })}
              >
                <Icon name={masterFile ? 'replace' : 'upload'} />
                {masterFile ? 'Replace master file' : 'Upload master'}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={isBusy}
                onClick={onOpenBaseCv}
              >
                <Icon name="edit" />
                Edit master text
              </button>
            </div>
          </ResumeProgressCard>
          <ResumeProgressCard
            icon="assessment"
            title="2. Fit assessment"
            status={fitStatus}
            statusControl={renderStatusControl('fit', fitStatus)}
          >
            <p>
              {fitAssessment && fitAssessment.totalTerms > 0
                ? `${fitAssessment.scorePercent}% local keyword match`
                : 'Compare saved master text with this job.'}
            </p>
            <button
              type="button"
              className="secondary"
              disabled={isFitActionDisabled}
              onClick={handleAssess}
            >
              <Icon name="assessment" />
              Open fit assessment
            </button>
          </ResumeProgressCard>
          <ResumeProgressCard
            icon="upload"
            title="3. Tailored resume"
            status={tailoredStatus}
            statusControl={renderStatusControl('tailored', tailoredStatus)}
          >
            <p>{tailoredFile?.name ?? 'No tailored file uploaded yet'}</p>
            <button
              type="button"
              className="secondary"
              disabled={isFileActionDisabled}
              onClick={handleChooseTailored}
            >
              <Icon name={tailoredFile ? 'replace' : 'upload'} />
              {tailoredFile ? 'Replace tailored file' : 'Upload tailored'}
            </button>
          </ResumeProgressCard>
          <ResumeProgressCard
            icon="check"
            title="4. Apply resume"
            status={applyStatus}
            statusControl={renderStatusControl('apply', applyStatus)}
          >
            <p>
              {application.appliedDate
                ? `Applied on ${application.appliedDate}`
                : 'Submit externally, then record the date here.'}
            </p>
            <button
              type="button"
              disabled={!canRecordApplied || isConfirmingApply}
              onClick={handleBeginApply}
            >
              <Icon name="check" />
              Record as applied
            </button>
          </ResumeProgressCard>
        </div>
        {isConfirmingApply && (
          <form className="resume-apply-confirm" onSubmit={handleConfirmApplied}>
            <p>
              This records an application you already submitted. It does not send a resume,
              contact an employer, or move the pipeline stage.
            </p>
            <label>
              Applied date
              <input
                type="date"
                required
                value={appliedDate}
                disabled={isBusy}
                onChange={(event) => setAppliedDate(event.target.value)}
              />
            </label>
            <div className="resume-actions">
              <button
                type="button"
                className="secondary"
                disabled={isBusy}
                onClick={() => setIsConfirmingApply(false)}
              >
                Cancel
              </button>
              <button type="submit" disabled={!canRecordApplied}>
                <Icon name="check" />
                Confirm applied
              </button>
            </div>
          </form>
        )}
      </section>
      <section className="resume-surface resume-workspace" aria-label="Resume tailoring workspace">
        <div className="resume-tabs" role="tablist" aria-label="Resume workspace sections">
          <button
            ref={tailoredTab}
            type="button"
            role="tab"
            id="resume-tab-tailored"
            aria-controls="resume-panel-tailored"
            tabIndex={tab === 'tailored' ? 0 : -1}
            onKeyDown={handleTabKey}
            className={tab === 'tailored' ? 'is-current' : 'secondary'}
            aria-selected={tab === 'tailored'}
            onClick={() => setTab('tailored')}
          >
            <Icon name="upload" />
            Tailored resume upload
          </button>
          <button
            ref={fitTab}
            type="button"
            role="tab"
            id="resume-tab-fit"
            aria-controls="resume-panel-fit"
            tabIndex={tab === 'fit' ? 0 : -1}
            onKeyDown={handleTabKey}
            className={tab === 'fit' ? 'is-current' : 'secondary'}
            aria-selected={tab === 'fit'}
            onClick={() => setTab('fit')}
          >
            <Icon name="assessment" />
            Fit assessment
          </button>
        </div>
        <div
          id="resume-panel-tailored"
          role="tabpanel"
          aria-labelledby="resume-tab-tailored"
          tabIndex={0}
          hidden={tab !== 'tailored'}
        >
          <ResumeTailoringPanel
            fitAssessment={fitAssessment}
            completedTerms={completedTerms}
            tailoredFile={tailoredFile}
            isActionDisabled={isFileActionDisabled}
            onToggleTerm={handleToggleTerm}
            onChooseTailored={handleChooseTailored}
          />
        </div>
        <div
          id="resume-panel-fit"
          role="tabpanel"
          aria-labelledby="resume-tab-fit"
          tabIndex={0}
          hidden={tab !== 'fit'}
        >
          <ResumeFitPanel
            fitAssessment={fitAssessment}
            hasMasterText={hasMasterText}
            isAssessDisabled={isFitActionDisabled}
            onAssess={handleAssess}
          />
        </div>
        <details className="resume-text-draft" open={draft.isEditing || undefined}>
          <summary>
            <span className="icon-label">
              <Icon name="edit" />
              Optional text draft editor
            </span>
          </summary>
          <CvDraftContent
            application={application}
            isDisabled={isDisabled || isFileBusy}
            onGuardChange={setDraftGuard}
            onOpenBaseCv={onOpenBaseCv}
            presenter={draft}
          />
        </details>
      </section>
      <ResumeJobDetailsSection
        application={application}
        metadata={metadata}
        isBusy={isBusy}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </div>
  );
}
