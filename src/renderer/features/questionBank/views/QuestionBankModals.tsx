import type { Application } from '../../../../shared/contracts/application';
import type { AiConfiguration } from '../../../../shared/contracts/aiSettings';
import {
  questionCategories,
  type QuestionCategory,
  type QuestionSummary,
} from '../../../../shared/contracts/questionBank';
import type { JSX } from 'react';
import { Modal } from '../../../components/ui/Modal';
import type {
  ConsentOptions,
  DeleteQuestionState,
  QuestionFormState,
} from '../presenters/useQuestionBankPresenter';

interface QuestionBankModalsProps {
  selected: QuestionSummary | null;
  targetApplication: Application | null;
  targetRound: string;
  framework: string;
  activeAiConfig: AiConfiguration | null;
  questionForm: QuestionFormState | null;
  isSavingQuestion: boolean;
  questionFormError: string;
  onUpdateQuestionForm: (patch: Partial<QuestionFormState>) => void;
  onCloseQuestionForm: () => void;
  onSubmitQuestionForm: () => Promise<void>;
  deleteState: DeleteQuestionState | null;
  isDeletingQuestion: boolean;
  onCancelDeleteQuestion: () => void;
  onConfirmDeleteQuestion: () => Promise<void>;
  isClearMasterOpen: boolean;
  isSavingMaster: boolean;
  onCancelClearMaster: () => void;
  onConfirmClearMaster: () => Promise<void>;
  replaceTarget: { applicationCompany: string; round: string; content: string } | null;
  isSavingVariant: boolean;
  onCancelReplaceVariant: () => void;
  onConfirmReplaceVariant: () => Promise<void>;
  isConsentOpen: boolean;
  consentOptions: ConsentOptions;
  onSetConsentOptions: (updater: (previous: ConsentOptions) => ConsentOptions) => void;
  onCloseTailorConsent: () => void;
  onExecuteTailor: () => Promise<void>;
  pendingNavigation: { label: string } | null;
  onCancelPendingNavigation: () => void;
  onConfirmPendingNavigation: () => void;
}

function describeActiveAi(activeAiConfig: AiConfiguration | null): string {
  if (!activeAiConfig) {
    return 'No active AI model is configured in Settings. Configure and activate one before sending.';
  }
  const provider = activeAiConfig.kind === 'cloud' ? activeAiConfig.provider : 'local';
  return `Provider: ${provider} · Model: ${activeAiConfig.model}. Provider charges and data retention depend on your configured service.`;
}

export function QuestionBankModals(props: Readonly<QuestionBankModalsProps>): JSX.Element {
  return (
    <>
      {props.questionForm && (
        <Modal
          title={props.questionForm.mode === 'create' ? 'Add Custom Question' : 'Edit Custom Question'}
          onCancel={props.onCloseQuestionForm}
        >
          <form
            className="qb-modal-form"
            onSubmit={(event) => {
              event.preventDefault();
              void props.onSubmitQuestionForm();
            }}
          >
            <label htmlFor="qb-form-prompt">
              Question prompt
              <input
                id="qb-form-prompt"
                type="text"
                maxLength={500}
                value={props.questionForm.prompt}
                disabled={props.isSavingQuestion}
                placeholder="e.g. How do you handle schema migrations with zero downtime?"
                onChange={(event) => props.onUpdateQuestionForm({ prompt: event.target.value })}
              />
            </label>
            <label htmlFor="qb-form-category">
              Category
              <select
                id="qb-form-category"
                value={props.questionForm.category}
                disabled={props.isSavingQuestion}
                onChange={(event) => props.onUpdateQuestionForm({ category: event.target.value as QuestionCategory })}
              >
                {questionCategories.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </label>
            {props.questionForm.mode === 'create' && (
              <label htmlFor="qb-form-master">
                Master answer (optional)
                <textarea
                  id="qb-form-master"
                  rows={4}
                  maxLength={40000}
                  value={props.questionForm.masterAnswer}
                  disabled={props.isSavingQuestion}
                  placeholder="Draft your reusable master answer..."
                  onChange={(event) => props.onUpdateQuestionForm({ masterAnswer: event.target.value })}
                />
              </label>
            )}
            {props.questionFormError && <p className="alert" role="alert">{props.questionFormError}</p>}
            <div className="actions">
              <button
                type="button"
                className="secondary"
                disabled={props.isSavingQuestion}
                onClick={props.onCloseQuestionForm}
              >
                Cancel
              </button>
              <button type="submit" disabled={props.isSavingQuestion}>
                {props.isSavingQuestion ? 'Saving…' : 'Save question'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {props.deleteState && (
        <Modal title="Delete personal question?" onCancel={props.onCancelDeleteQuestion}>
          <p>Deleting this personal question permanently removes it along with its dependent records:</p>
          {props.deleteState.isLoadingImpact && <p role="status">Checking dependent answers…</p>}
          {!props.deleteState.isLoadingImpact && props.deleteState.impact && (
            <ul className="qb-impact-list">
              <li>Master answer: {props.deleteState.impact.hasMasterAnswer ? 'Yes (will be deleted)' : 'None'}</li>
              <li>Role-specific variants: {props.deleteState.impact.variantCount}</li>
              <li>Mock-only drafts: {props.deleteState.impact.mockDraftCount}</li>
              <li>Legacy STAR practice answers: {props.deleteState.impact.practiceAnswerCount}</li>
            </ul>
          )}
          {props.deleteState.error && <p className="alert" role="alert">{props.deleteState.error}</p>}
          <div className="actions">
            <button
              type="button"
              className="secondary"
              disabled={props.isDeletingQuestion}
              onClick={props.onCancelDeleteQuestion}
            >
              Cancel
            </button>
            <button
              type="button"
              className="danger"
              disabled={props.isDeletingQuestion}
              onClick={() => { void props.onConfirmDeleteQuestion(); }}
            >
              {props.isDeletingQuestion ? 'Deleting…' : 'Delete question'}
            </button>
          </div>
        </Modal>
      )}

      {props.isClearMasterOpen && (
        <Modal title="Clear saved master answer?" onCancel={props.onCancelClearMaster}>
          <p>
            Saving a blank master answer removes only your reusable master answer for this question. Existing saved
            role-specific variants and practice answers are not affected.
          </p>
          <div className="actions">
            <button type="button" className="secondary" disabled={props.isSavingMaster} onClick={props.onCancelClearMaster}>
              Keep master answer
            </button>
            <button
              type="button"
              className="danger"
              disabled={props.isSavingMaster}
              onClick={() => { void props.onConfirmClearMaster(); }}
            >
              Clear master answer
            </button>
          </div>
        </Modal>
      )}

      {props.replaceTarget && (
        <Modal title="Replace saved application variant?" onCancel={props.onCancelReplaceVariant}>
          <p>
            A saved answer already exists for <strong>{props.replaceTarget.applicationCompany}</strong> ({props.replaceTarget.round} round).
            Replacing it overwrites the previous variant:
          </p>
          <pre className="qb-variant-content">{props.replaceTarget.content}</pre>
          <div className="actions">
            <button type="button" className="secondary" disabled={props.isSavingVariant} onClick={props.onCancelReplaceVariant}>
              Cancel
            </button>
            <button
              type="button"
              disabled={props.isSavingVariant}
              onClick={() => { void props.onConfirmReplaceVariant(); }}
            >
              {props.isSavingVariant ? 'Replacing…' : 'Replace saved variant'}
            </button>
          </div>
        </Modal>
      )}

      {props.isConsentOpen && props.selected && props.targetApplication && (
        <Modal title="Review AI tailoring request" onCancel={props.onCloseTailorConsent}>
          <div className="qb-consent-body">
            <p className="qb-muted">{describeActiveAi(props.activeAiConfig)}</p>
            <p><strong>Question:</strong> {props.selected.prompt}</p>
            <p><strong>Interview round:</strong> {props.targetRound} · <strong>Framework:</strong> {props.framework}</p>
            <p><strong>Master answer text to send:</strong></p>
            <pre className="qb-variant-content">{props.selected.masterAnswer?.content ?? ''}</pre>
            <fieldset className="qb-consent-fields">
              <legend>Optional job context to include</legend>
              <label className="qb-checkbox">
                <input
                  type="checkbox"
                  checked={props.consentOptions.includePosition}
                  onChange={(event) => props.onSetConsentOptions((prev) => ({ ...prev, includePosition: event.target.checked }))}
                />
                <span>Position ({props.targetApplication.position})</span>
              </label>
              <label className="qb-checkbox">
                <input
                  type="checkbox"
                  checked={props.consentOptions.includeRequirements}
                  onChange={(event) => props.onSetConsentOptions((prev) => ({ ...prev, includeRequirements: event.target.checked }))}
                />
                <span>Position requirements</span>
              </label>
              <label className="qb-checkbox">
                <input
                  type="checkbox"
                  checked={props.consentOptions.includeJobDescription}
                  onChange={(event) => props.onSetConsentOptions((prev) => ({ ...prev, includeJobDescription: event.target.checked }))}
                />
                <span>Job description</span>
              </label>
            </fieldset>
          </div>
          <div className="actions">
            <button type="button" className="secondary" onClick={props.onCloseTailorConsent}>
              Cancel
            </button>
            <button
              type="button"
              disabled={!props.activeAiConfig}
              onClick={() => { void props.onExecuteTailor(); }}
            >
              Send &amp; tailor
            </button>
          </div>
        </Modal>
      )}

      {props.pendingNavigation && (
        <Modal title="Discard unsaved master edits?" onCancel={props.onCancelPendingNavigation}>
          <p>{props.pendingNavigation.label}</p>
          <div className="actions">
            <button type="button" className="secondary" onClick={props.onCancelPendingNavigation}>
              Keep editing
            </button>
            <button type="button" className="danger" onClick={props.onConfirmPendingNavigation}>
              Discard edits
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
