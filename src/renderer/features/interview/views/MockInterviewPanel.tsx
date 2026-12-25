import type { JSX, RefObject } from 'react';
import type { PracticeAnswerInput } from '../../../../shared/contracts/interviewPrep';
import { Icon } from '../../../components/ui/Icon';
import type { InterviewWorkspacePresenter } from '../presenters/useInterviewWorkspacePresenter';
import { DeleteQuestionDialog, QuestionEditorDialog } from './QuestionDialogs';

interface MockInterviewPanelProps {
  workspace: InterviewWorkspacePresenter;
  isDisabled: boolean;
  selectorRef: RefObject<HTMLSelectElement | null>;
  addQuestionRef: RefObject<HTMLButtonElement | null>;
}

const starFields: readonly { field: keyof PracticeAnswerInput; label: string; id: string }[] = [
  { field: 'situation', label: 'Situation', id: 'interview-answer-situation' },
  { field: 'task', label: 'Task', id: 'interview-answer-task' },
  { field: 'action', label: 'Action', id: 'interview-answer-action' },
  { field: 'result', label: 'Result', id: 'interview-answer-result' },
];

function formattedTime(value: string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function MockInterviewPanel({
  workspace,
  isDisabled,
  selectorRef,
  addQuestionRef,
}: MockInterviewPanelProps): JSX.Element {
  const busy = isDisabled || workspace.isBusy;
  const selectionDisabled = busy || workspace.questionOptions.length === 0;
  const questionControlsDisabled = selectionDisabled || Boolean(workspace.questionsLoadError);
  const selected = workspace.selectedQuestion;
  const selectedPersonal = selected?.source === 'personal'
    ? workspace.personalQuestions.find((question) => question.id === selected.id) ?? null
    : null;
  const builtins = workspace.questionOptions.filter((question) => question.source === 'builtin');
  const personals = workspace.questionOptions.filter((question) => question.source === 'personal');
  const answerFieldsDisabled = busy || workspace.answerLoading || Boolean(workspace.answerLoadError);
  const canSaveAnswer = !busy && Boolean(selected) && !workspace.answerLoading
    && !workspace.answerLoadError;
  const deleteDiscardsAnswer = Boolean(
    workspace.deleteQuestionTarget
    && selected
    && workspace.deleteQuestionTarget.id === selected.id
    && workspace.answerDirty,
  );

  return (
    <div className="interview-panel-content">
      <header className="interview-workspace-heading">
        <div>
          <h3><Icon name="edit" size={18} />Mock interview</h3>
          <p>Choose a question, write your own STAR notes, and save practice answers locally.</p>
        </div>
        <div className="interview-badge-row">
          <span className="badge status-interviewing">Round: {workspace.activeRound}</span>
          {selected && (
            <span className="badge status-applied">
              {selected.source === 'builtin' ? 'Built-in' : 'Personal'}
            </span>
          )}
        </div>
      </header>

      {workspace.questionsLoading && <p role="status">Loading personal questions…</p>}
      {workspace.questionsLoadError && (
        <div className="alert" role="alert">
          <p>{workspace.questionsLoadError}</p>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={() => { void workspace.loadQuestions(); }}
          >
            Retry loading personal questions
          </button>
        </div>
      )}
      {workspace.questionNotice && (
        <div className="notice" role="status">
          <span>{workspace.questionNotice}</span>
          <button type="button" className="secondary" onClick={workspace.dismissQuestionNotice}>
            Dismiss
          </button>
        </div>
      )}

      <div className="interview-question-toolbar">
        <label htmlFor="interview-question-select">
          Practice question
          <select
            ref={selectorRef}
            id="interview-question-select"
            value={workspace.selectedQuestionKey ?? ''}
            disabled={selectionDisabled}
            onChange={(event) => workspace.selectQuestion(event.target.value)}
          >
            {workspace.questionOptions.length === 0 && (
              <option value="">No questions for this round</option>
            )}
            {builtins.length > 0 && (
              <optgroup label="Built-in">
                {builtins.map((question) => (
                  <option key={question.key} value={question.key}>{question.prompt}</option>
                ))}
              </optgroup>
            )}
            {personals.length > 0 && (
              <optgroup label="Personal">
                {personals.map((question) => (
                  <option key={question.key} value={question.key}>{question.prompt}</option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <div className="interview-question-actions">
          <button
            type="button"
            className="secondary"
            disabled={selectionDisabled}
            onClick={workspace.nextQuestion}
          >
            <Icon name="replace" size={16} />Next question
          </button>
          <button
            ref={addQuestionRef}
            type="button"
            className="secondary"
            disabled={questionControlsDisabled}
            onClick={workspace.beginAddQuestion}
          >
            <Icon name="edit" size={16} />Add personal question
          </button>
          {selectedPersonal && (
            <>
              <button
                type="button"
                className="secondary"
                disabled={questionControlsDisabled}
                onClick={() => workspace.beginEditQuestion(selectedPersonal)}
              >
                <Icon name="edit" size={16} />Edit question
              </button>
              <button
                type="button"
                className="secondary danger"
                disabled={questionControlsDisabled}
                onClick={() => workspace.requestDeleteQuestion(selectedPersonal)}
              >
                <Icon name="trash" size={16} />Delete question
              </button>
            </>
          )}
        </div>
      </div>

      {!selected && (
        <div className="interview-empty" role="status">
          <p>
            No practice question exists for the {workspace.activeRound} round yet.
            Add a personal question to start practising.
          </p>
        </div>
      )}

      {selected && (
        <div className="interview-practice-grid">
          <section className="interview-question-card" aria-labelledby="interview-question-heading">
            <header>
              <h3 id="interview-question-heading"><Icon name="briefcase" size={18} />Question prompt</h3>
              <span className="badge">
                {selected.source === 'builtin' ? 'Built-in · read-only' : 'Personal · editable'}
              </span>
            </header>
            <p className="interview-question-prompt">{selected.prompt}</p>
            <p className="interview-help">
              {selected.source === 'builtin'
                ? 'Built-in questions ship locally with the app and cannot be edited or deleted.'
                : 'Personal questions are stored in your local question bank for this profile.'}
            </p>
          </section>

          <form
            className="interview-answer-card"
            aria-labelledby="interview-answer-heading"
            onSubmit={(event) => {
              event.preventDefault();
              void workspace.saveAnswer();
            }}
          >
            <header>
              <h3 id="interview-answer-heading"><Icon name="checklist" size={18} />Practice answer</h3>
            </header>
            <p className="interview-help">
              Answers are saved locally for practice only. Nothing is submitted, and no AI feedback,
              scoring, or review is generated.
            </p>

            {workspace.answerLoading && <p role="status">Loading saved practice answer…</p>}
            {workspace.answerLoadError && (
              <div className="alert" role="alert">
                <p>{workspace.answerLoadError}</p>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={workspace.reloadAnswer}
                >
                  Retry loading practice answer
                </button>
              </div>
            )}
            {!workspace.answerLoading && !workspace.answerLoadError && (
              <>
                {workspace.answerSaving && <p role="status">Saving practice answer…</p>}
                {!workspace.answerSaving && workspace.answerDirty && (
                  <p role="status">Unsaved practice answer edits. Save practice answer to keep them.</p>
                )}
                {!workspace.answerSaving && !workspace.answerDirty && workspace.answerHasSavedRecord && (
                  <p role="status">
                    Saved locally for this application and question
                    {workspace.answerUpdatedAt && (
                      <> · <time dateTime={workspace.answerUpdatedAt}>{formattedTime(workspace.answerUpdatedAt)}</time></>
                    )}.
                  </p>
                )}
                {!workspace.answerSaving && !workspace.answerDirty && !workspace.answerHasSavedRecord && (
                  <p role="status">No saved practice answer for this question yet.</p>
                )}
              </>
            )}
            {workspace.answerSaveError && (
              <div className="alert" role="alert">
                <p>{workspace.answerSaveError}</p>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy || Boolean(workspace.answerLoadError)}
                  onClick={() => { void workspace.retryAnswer(); }}
                >
                  Retry practice answer save
                </button>
              </div>
            )}
            {workspace.answerNotice && (
              <div className="notice" role="status">
                <span>{workspace.answerNotice}</span>
                <button type="button" className="secondary" onClick={workspace.dismissAnswerNotice}>
                  Dismiss
                </button>
              </div>
            )}

            <div className="interview-star-grid">
              {starFields.map(({ field, label, id }) => (
                <label key={field} htmlFor={id}>
                  {label}
                  <textarea
                    id={id}
                    rows={4}
                    maxLength={10000}
                    value={workspace.answerDraft[field]}
                    disabled={answerFieldsDisabled}
                    onChange={(event) => workspace.changeAnswerField(field, event.target.value)}
                  />
                </label>
              ))}
            </div>

            <div className="interview-form-actions">
              <button type="submit" disabled={!canSaveAnswer || workspace.answerSaving}>
                {workspace.answerSaving ? 'Saving…' : 'Save practice answer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {workspace.questionEditor && (
        <QuestionEditorDialog
          editor={workspace.questionEditor}
          isSaving={workspace.questionSaving}
          onChangePrompt={workspace.changeQuestionPrompt}
          onChangeRound={workspace.changeQuestionRound}
          onSave={() => { void workspace.saveQuestion(); }}
          onCancel={workspace.cancelQuestionEditor}
        />
      )}
      {workspace.deleteQuestionTarget && (
        <DeleteQuestionDialog
          target={workspace.deleteQuestionTarget}
          isDeleting={workspace.deletingQuestion}
          error={workspace.deleteQuestionError}
          discardsUnsavedAnswer={deleteDiscardsAnswer}
          onCancel={workspace.cancelDeleteQuestion}
          onConfirm={() => { void workspace.confirmDeleteQuestion(); }}
        />
      )}
    </div>
  );
}
