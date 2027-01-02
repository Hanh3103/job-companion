import type { JSX } from 'react';
import { Modal } from '../../../components/ui/Modal';
import type { FitConsentOptions, FitConsentPreview } from '../presenters/useCvDraftPresenter';

interface FitAssessmentConsentDialogProps {
  preview: FitConsentPreview;
  options: FitConsentOptions;
  resumeText: string;
  focusInstructions: string;
  error: string;
  isSending: boolean;
  onChangeText: (value: string) => void;
  onChangeFocus: (value: string) => void;
  onSetOption: (field: keyof FitConsentOptions, checked: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
}
export function FitAssessmentConsentDialog({ preview, options, resumeText, focusInstructions, error,
  isSending, onChangeText, onChangeFocus, onSetOption, onCancel, onConfirm }: FitAssessmentConsentDialogProps): JSX.Element {
  const includeJob = options.includePosition && options.includeRequirements && options.includeJobDescription;
  const hasJob = (options.includeRequirements && Boolean(preview.positionRequirement.trim()))
    || (options.includeJobDescription && Boolean(preview.jobDescription.trim()));
  const canConfirm = Boolean(resumeText.trim()) && resumeText.length <= 60000 && focusInstructions.length <= 2000 && hasJob;
  return <Modal title="Fit assessment AI inputs" className="resume-tailor-input-modal" closeOnBackdrop onCancel={onCancel}>
    <div className="resume-consent-body">
      <p>Review what will be sent to <strong>{preview.providerLabel} — {preview.model}</strong>. Provider charges and data retention depend on your configured service.</p>
      <label htmlFor="fit-assessment-resume"><strong>Resume text to assess</strong></label>
      <p id="fit-assessment-master">Loaded from selected master: {preview.masterTitle}. Edits apply only to this assessment and do not change your saved master or tailored draft.</p>
      <textarea id="fit-assessment-resume" rows={14} maxLength={60000} value={resumeText} disabled={isSending}
        aria-describedby="fit-assessment-master" onChange={event => onChangeText(event.target.value)} />
      <fieldset className="resume-consent-fields" disabled={isSending}>
        <legend>Context to include</legend>
        <label className="resume-consent-checkbox"><input type="checkbox" checked={includeJob} onChange={event => {
          for (const field of ['includePosition', 'includeRequirements', 'includeJobDescription'] as const) onSetOption(field, event.target.checked);
        }} /><span>Job description &amp; key requirements</span></label>
        <p>The available saved role title, job description, and key requirements are included together.</p>
        {includeJob && <div>
          {preview.position.trim() && <pre className="resume-consent-excerpt">{preview.position}</pre>}
          {preview.positionRequirement.trim() && <pre className="resume-consent-excerpt">{preview.positionRequirement}</pre>}
          {preview.jobDescription.trim() && <pre className="resume-consent-excerpt">{preview.jobDescription}</pre>}
        </div>}
      </fieldset>
      <label htmlFor="fit-assessment-focus"><strong>Evaluation focus or extra instructions (optional)</strong></label>
      <textarea id="fit-assessment-focus" rows={3} maxLength={2000} value={focusInstructions} disabled={isSending}
        placeholder="For example, focus on technical skills or leadership evidence." onChange={event => onChangeFocus(event.target.value)} />
      <p>Focus can prioritize skills and category selection; it is not evidence. The overall score is the rounded mean of three categories.</p>
      <p>This is a subjective AI estimate, not a hiring probability or verified measure of ability. Results stay in memory for this visit; a successful scored assessment sets Step 2 to Assessed.</p>
      {!hasJob && <p role="alert">Include non-empty saved job requirements or a job description to assess fit.</p>}
      {error && <p className="alert" role="alert">{error}</p>}
    </div>
    <div className="actions">
      <button type="button" className="secondary" disabled={isSending} onClick={onCancel}>Cancel</button>
      <button type="button" disabled={isSending || !canConfirm} onClick={onConfirm}>Run fit assessment</button>
    </div>
  </Modal>;
}
