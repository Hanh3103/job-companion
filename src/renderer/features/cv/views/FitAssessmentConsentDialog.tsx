import type { JSX } from 'react';
import { Modal } from '../../../components/ui/Modal';
import type {
  FitConsentOptions,
  FitConsentPreview,
} from '../presenters/useCvDraftPresenter';

interface FitAssessmentConsentDialogProps {
  preview: FitConsentPreview;
  options: FitConsentOptions;
  isSending: boolean;
  onSetOption: (field: keyof FitConsentOptions, checked: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function FitAssessmentConsentDialog({
  preview,
  options,
  isSending,
  onSetOption,
  onCancel,
  onConfirm,
}: FitAssessmentConsentDialogProps): JSX.Element {
  const includedRequirements = options.includeRequirements
    && preview.positionRequirement.trim().length > 0;
  const includedDescription = options.includeJobDescription
    && preview.jobDescription.trim().length > 0;
  const canConfirm = includedRequirements || includedDescription;

  return (
    <Modal title="Review AI fit assessment request" onCancel={onCancel}>
      <div className="resume-consent-body">
        <p>
          <strong>Master resume:</strong> {preview.masterTitle}
        </p>
        <p>
          <strong>Provider:</strong> {preview.providerLabel} — {preview.model}. Provider charges and
          data retention depend on your configured service.
        </p>
        <p>
          The result is a subjective AI estimate of the supplied evidence. It is not a hiring
          probability, ATS certification, or verified measure of ability. Results stay in memory for
          this visit only.
        </p>
        <p>
          Review the exact text to be sent. Resume text can contain personal data; remove optional
          job context you do not want to send.
        </p>
        <p><strong>Master resume text to send:</strong></p>
        <pre className="resume-consent-text">{preview.resumeText}</pre>
        <fieldset className="resume-consent-fields">
          <legend>Optional job context to include</legend>
          <label className="resume-consent-checkbox">
            <input
              type="checkbox"
              checked={options.includePosition}
              onChange={(event) => onSetOption('includePosition', event.target.checked)}
            />
            <span>Position</span>
          </label>
          {preview.position.trim() ? (
            <pre className="resume-consent-excerpt">{preview.position}</pre>
          ) : (
            <p>No saved position text.</p>
          )}
          <label className="resume-consent-checkbox">
            <input
              type="checkbox"
              checked={options.includeRequirements}
              onChange={(event) => onSetOption('includeRequirements', event.target.checked)}
            />
            <span>Position requirements</span>
          </label>
          {preview.positionRequirement.trim() ? (
            <pre className="resume-consent-excerpt">{preview.positionRequirement}</pre>
          ) : (
            <p>No saved position requirements.</p>
          )}
          <label className="resume-consent-checkbox">
            <input
              type="checkbox"
              checked={options.includeJobDescription}
              onChange={(event) => onSetOption('includeJobDescription', event.target.checked)}
            />
            <span>Job description</span>
          </label>
          {preview.jobDescription.trim() ? (
            <pre className="resume-consent-excerpt">{preview.jobDescription}</pre>
          ) : (
            <p>No saved job description.</p>
          )}
        </fieldset>
        {!canConfirm && (
          <p role="alert">
            Keep non-empty position requirements or the job description to run fit assessment.
          </p>
        )}
      </div>
      <div className="actions">
        <button type="button" className="secondary" disabled={isSending} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" disabled={isSending || !canConfirm} onClick={onConfirm}>
          Run fit assessment
        </button>
      </div>
    </Modal>
  );
}
