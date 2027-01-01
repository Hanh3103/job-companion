import type { JSX } from 'react';
import { Modal } from '../../../components/ui/Modal';
import type {
  TailorConsentOptions,
  TailorConsentPreview,
} from '../presenters/useTailorResumePresenter';

interface TailorResumeConsentDialogProps {
  preview: TailorConsentPreview;
  options: TailorConsentOptions;
  isSending: boolean;
  onSetOption: (field: keyof TailorConsentOptions, checked: boolean) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

export function TailorResumeConsentDialog({
  preview,
  options,
  isSending,
  onSetOption,
  onCancel,
  onConfirm,
}: TailorResumeConsentDialogProps): JSX.Element {
  return (
    <Modal title="Review AI tailoring request" onCancel={onCancel}>
      <div className="resume-consent-body">
        <p>
          <strong>Provider:</strong> {preview.providerLabel} — {preview.model}. Provider charges and
          data retention depend on your configured service.
        </p>
        <p>
          Review the exact text to be sent. Resume text can contain personal data; remove optional
          context you do not want to send.
        </p>
        <p><strong>Resume text to send:</strong></p>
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
      </div>
      <div className="actions">
        <button type="button" className="secondary" disabled={isSending} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" disabled={isSending} onClick={onConfirm}>
          Send &amp; generate suggestions
        </button>
      </div>
    </Modal>
  );
}
