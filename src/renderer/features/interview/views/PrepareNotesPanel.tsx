import type { JSX } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { InterviewWorkspacePresenter } from '../presenters/useInterviewWorkspacePresenter';

interface PrepareNotesPanelProps {
  workspace: InterviewWorkspacePresenter;
  isDisabled: boolean;
}

function formattedTime(value: string): string {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function PrepareNotesPanel({ workspace, isDisabled }: PrepareNotesPanelProps): JSX.Element {
  const busy = isDisabled || workspace.isBusy;
  const fieldsDisabled = busy || workspace.notesLoading || Boolean(workspace.notesLoadError);
  const canSave = !busy && !workspace.notesLoading && !workspace.notesLoadError;

  return (
    <div className="interview-panel-content">
      <header className="interview-workspace-heading">
        <div>
          <h3><Icon name="file" size={18} />Prepare notes</h3>
          <p>
            Collect questions to ask the interviewer and key talking points for this application and round.
          </p>
        </div>
        <div className="interview-badge-row">
          <span className="badge status-interviewing">Round: {workspace.activeRound}</span>
        </div>
      </header>

      <p className="interview-help">
        Prep notes are saved locally for this application and round only. They stay separate from
        Activity notes and do not update the application, pipeline stage, or history.
      </p>

      {workspace.notesLoading && <p role="status">Loading saved prep notes…</p>}
      {workspace.notesLoadError && (
        <div className="alert" role="alert">
          <p>{workspace.notesLoadError}</p>
          <button
            type="button"
            className="secondary"
            disabled={busy}
            onClick={workspace.reloadNotes}
          >
            Retry loading prep notes
          </button>
        </div>
      )}
      {!workspace.notesLoading && !workspace.notesLoadError && (
        <>
          {workspace.notesSaving && <p role="status">Saving prep notes…</p>}
          {!workspace.notesSaving && workspace.notesDirty && (
            <p role="status">Unsaved prep notes. Save prep notes to keep them.</p>
          )}
          {!workspace.notesSaving && !workspace.notesDirty && workspace.notesHasSavedRecord && (
            <p role="status">
              Prep notes saved locally for this application and round
              {workspace.notesUpdatedAt && (
                <> · <time dateTime={workspace.notesUpdatedAt}>{formattedTime(workspace.notesUpdatedAt)}</time></>
              )}.
            </p>
          )}
          {!workspace.notesSaving && !workspace.notesDirty && !workspace.notesHasSavedRecord && (
            <p role="status">No prep notes saved for this round yet.</p>
          )}
        </>
      )}
      {workspace.notesSaveError && (
        <div className="alert" role="alert">
          <p>{workspace.notesSaveError}</p>
          <button
            type="button"
            className="secondary"
            disabled={busy || Boolean(workspace.notesLoadError)}
            onClick={() => { void workspace.retryNotes(); }}
          >
            Retry prep notes save
          </button>
        </div>
      )}
      {workspace.notesNotice && (
        <div className="notice" role="status">
          <span>{workspace.notesNotice}</span>
          <button type="button" className="secondary" onClick={workspace.dismissNotesNotice}>
            Dismiss
          </button>
        </div>
      )}

      <form
        className="interview-notes-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void workspace.saveNotes();
        }}
      >
        <label htmlFor="interview-notes-questions">
          Questions to ask the interviewer
          <textarea
            id="interview-notes-questions"
            rows={6}
            maxLength={10000}
            value={workspace.notesDraft.questionsToAsk}
            disabled={fieldsDisabled}
            onChange={(event) => workspace.changeNotesField('questionsToAsk', event.target.value)}
          />
        </label>
        <label htmlFor="interview-notes-talking-points">
          Key talking points and interview prep notes
          <textarea
            id="interview-notes-talking-points"
            rows={8}
            maxLength={10000}
            value={workspace.notesDraft.talkingPoints}
            disabled={fieldsDisabled}
            onChange={(event) => workspace.changeNotesField('talkingPoints', event.target.value)}
          />
        </label>
        <div className="interview-form-actions">
          <button type="submit" disabled={!canSave || workspace.notesSaving}>
            {workspace.notesSaving ? 'Saving…' : 'Save prep notes'}
          </button>
        </div>
      </form>
    </div>
  );
}
