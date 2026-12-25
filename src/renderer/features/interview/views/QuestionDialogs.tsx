import type { JSX } from 'react';
import { interviewRounds, type PersonalQuestion } from '../../../../shared/contracts/interviewPrep';
import { Modal } from '../../../components/ui/Modal';
import type { InterviewQuestionEditorState } from '../presenters/useInterviewWorkspacePresenter';

interface QuestionEditorDialogProps {
  editor: InterviewQuestionEditorState;
  isSaving: boolean;
  onChangePrompt: (value: string) => void;
  onChangeRound: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function QuestionEditorDialog({
  editor,
  isSaving,
  onChangePrompt,
  onChangeRound,
  onSave,
  onCancel,
}: QuestionEditorDialogProps): JSX.Element {
  const promptError = editor.errors.prompt;
  const roundError = editor.errors.round;
  const title = editor.mode === 'create' ? 'Add personal question' : 'Edit personal question';

  return (
    <Modal title={title} onCancel={onCancel}>
      <form
        className="interview-question-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          onSave();
        }}
      >
        <p className="interview-help">
          Personal questions are stored locally. Built-in questions remain separate and read-only.
        </p>
        {editor.error && <p className="alert" role="alert">{editor.error}</p>}
        <label htmlFor="personal-question-prompt">
          Question *
          <textarea
            id="personal-question-prompt"
            rows={5}
            maxLength={500}
            required
            autoFocus
            value={editor.values.prompt}
            disabled={isSaving}
            aria-invalid={Boolean(promptError)}
            aria-describedby={promptError ? 'personal-question-prompt-error' : undefined}
            onChange={(event) => onChangePrompt(event.target.value)}
          />
          {promptError && (
            <span id="personal-question-prompt-error" className="field-error">{promptError}</span>
          )}
        </label>
        <label htmlFor="personal-question-round">
          Round *
          <select
            id="personal-question-round"
            value={editor.values.round}
            disabled={isSaving}
            aria-invalid={Boolean(roundError)}
            aria-describedby={roundError ? 'personal-question-round-error' : undefined}
            onChange={(event) => onChangeRound(event.target.value)}
          >
            {interviewRounds.map((round) => (
              <option key={round} value={round}>{round}</option>
            ))}
          </select>
          {roundError && (
            <span id="personal-question-round-error" className="field-error">{roundError}</span>
          )}
        </label>
        <div className="actions">
          <button type="button" className="secondary" disabled={isSaving} onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" disabled={isSaving}>
            {isSaving ? 'Saving…' : 'Save question'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

interface DeleteQuestionDialogProps {
  target: PersonalQuestion;
  isDeleting: boolean;
  error: string;
  discardsUnsavedAnswer: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteQuestionDialog({
  target,
  isDeleting,
  error,
  discardsUnsavedAnswer,
  onCancel,
  onConfirm,
}: DeleteQuestionDialogProps): JSX.Element {
  return (
    <Modal title="Delete personal question?" onCancel={onCancel}>
      <p>
        Delete this personal question? This permanently removes the question and its saved practice
        answers across all applications:
      </p>
      <blockquote className="interview-delete-question-prompt">{target.prompt}</blockquote>
      {discardsUnsavedAnswer && (
        <p>Unsaved edits in this question&apos;s practice answer will also be discarded.</p>
      )}
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="actions">
        <button type="button" className="secondary" autoFocus disabled={isDeleting} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className="danger" disabled={isDeleting} onClick={onConfirm}>
          {isDeleting ? 'Deleting…' : 'Delete question'}
        </button>
      </div>
    </Modal>
  );
}
