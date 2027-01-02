import { useId, type JSX } from 'react';
import { Modal } from '../../../components/ui/Modal';
import { Icon } from '../../../components/ui/Icon';
import type { TailorConsentOptions, TailorConsentPreview } from '../presenters/useTailorResumePresenter';

interface TailorResumeConsentDialogProps {
  preview: TailorConsentPreview;
  options: TailorConsentOptions;
  resumeText: string;
  focusInstructions: string;
  error: string;
  isSending: boolean;
  onChangeText: (value: string) => void;
  onChangeFocus: (value: string) => void;
  onSetOption: (field: keyof TailorConsentOptions, checked: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function TailorResumeConsentDialog({ preview, options, resumeText, focusInstructions, error, isSending, onChangeText, onChangeFocus, onSetOption, onCancel, onConfirm }: TailorResumeConsentDialogProps): JSX.Element {
  const textId = useId();
  const hintId = useId();
  return (
    <Modal title="Tailor AI inputs" titleIcon={<Icon name="auto_awesome" size={24} />} className="resume-tailor-input-modal" closeOnBackdrop onCancel={onCancel}>
      <div className="resume-consent-body">
        <div className="resume-input-label-row"><label htmlFor={textId}>Resume text to analyze (Tailoring Pane)</label><span id={hintId}>Edits sync back when you generate.</span></div>
        <textarea id={textId} aria-describedby={hintId} className="resume-input-text" value={resumeText} maxLength={60000} rows={8} disabled={isSending} onChange={event => onChangeText(event.target.value)} />
        <fieldset className="resume-input-context">
          <legend>Context to include</legend>
          <label className="resume-consent-checkbox"><input type="checkbox" checked={options.includeJobContext} disabled={isSending} onChange={event => onSetOption('includeJobContext', event.target.checked)} /><span>Job description &amp; key requirements</span></label>
          <label className="resume-consent-checkbox"><input type="checkbox" checked={options.includeFitAssessment} disabled={isSending || !preview.fitContext} onChange={event => onSetOption('includeFitAssessment', event.target.checked)} /><span>Fit assessment strengths &amp; gaps</span></label>
          {!preview.fitContext && <p className="resume-input-muted">No current fit assessment is available. Fit context will not be sent.</p>}
        </fieldset>
        <label className="resume-input-focus">Focus or extra instructions (optional)<textarea value={focusInstructions} maxLength={2000} rows={2} disabled={isSending} placeholder="e.g. Emphasize Playwright CI speedups, remove legacy tools, keep concise…" onChange={event => onChangeFocus(event.target.value)} /></label>
        <details className="resume-input-preview"><summary>Review selected context and destination</summary>
          <p><strong>Provider:</strong> {preview.providerLabel} — {preview.model}.</p>
          {options.includeJobContext && <><p>Includes the saved role title, job description, and key requirements.</p><pre className="resume-consent-excerpt">{[preview.position, preview.positionRequirement, preview.jobDescription].filter(value => value.trim()).join('\n\n') || 'No saved job context is available.'}</pre></>}
          {options.includeFitAssessment && preview.fitContext && <><p>Fit assessment guidance only, not evidence of qualifications.</p><pre className="resume-consent-excerpt">{['Strengths', ...preview.fitContext.strengths, 'Gaps', ...preview.fitContext.gaps].join('\n')}</pre></>}
        </details>
        <p className="resume-input-muted">Generate sends this resume text, selected context, and any focus instructions to the configured model. Provider charges and data retention may apply. Cancel keeps the Tailoring Pane and suggestions unchanged.</p>
        {error && <p className="resume-tailor-error" role="alert">{error}</p>}
      </div>
      <div className="resume-input-actions">
        <button type="button" className="secondary" disabled={isSending} onClick={onCancel}>Cancel</button>
        <button type="button" className="resume-tailor-ai-button" disabled={isSending || !resumeText.trim()} onClick={onConfirm}><Icon name="auto_awesome" size={16} />Generate suggestions</button>
      </div>
    </Modal>
  );
}
