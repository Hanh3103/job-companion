import { useEffect, useRef, type JSX } from 'react';
import { entryKindLabels } from '../../../../shared/contracts/activity';
import { Modal } from '../../../components/ui/Modal';
import { UnsavedChangesDialog } from '../../applications/views/UnsavedChangesDialog';
import { buildActivityTimeline } from '../models/activityTimeline';
import { useActivityPresenter, type ActivityGuard } from '../presenters/useActivityPresenter';
import { InterviewForm } from './InterviewForm';
import { EntryForm } from './EntryForm';
import './activity.css';

interface ActivityPanelProps {
  applicationId: string;
  refreshToken?: string;
  isDisabled: boolean;
  onGuardChange: (guard: ActivityGuard) => void;
  onInterviewChange?: () => void;
}

export function ActivityPanel({ applicationId, refreshToken, isDisabled, onGuardChange, onInterviewChange }: ActivityPanelProps): JSX.Element {
  const presenter = useActivityPresenter(applicationId, onGuardChange, undefined, onInterviewChange);
  const lastRefresh = useRef(refreshToken);
  useEffect(() => {
    if (lastRefresh.current === refreshToken || presenter.isLoading || presenter.isBusy) return;
    lastRefresh.current = refreshToken;
    void presenter.load();
  }, [refreshToken, presenter.isLoading, presenter.isBusy, presenter.load]);
  const editorRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const editorWasOpen = useRef(false);
  const hasEditor = presenter.editor !== null;
  const cannotEdit = isDisabled || presenter.isBusy || presenter.isLoading || Boolean(presenter.loadError);
  const actionsDisabled = cannotEdit || hasEditor;
  const timeline = presenter.bundle ? buildActivityTimeline(presenter.bundle) : [];

  useEffect(() => {
    if (hasEditor) {
      if (!editorWasOpen.current) editorRef.current?.focus();
      editorWasOpen.current = true;
    } else if (editorWasOpen.current && !presenter.isBusy && !presenter.isLoading) {
      addRef.current?.focus();
      editorWasOpen.current = false;
    }
  }, [hasEditor, presenter.isBusy, presenter.isLoading]);

  return (
    <section className="activity-panel" aria-labelledby="activity-heading">
      <div className="activity-heading">
        <h2 id="activity-heading">Activity and planning</h2>
        <div className="application-detail-actions">
          <button
            type="button"
            className="secondary"
            disabled={actionsDisabled}
            onClick={presenter.addInterview}
          >
            Add interview
          </button>
          <button
            ref={addRef}
            type="button"
            className="secondary"
            disabled={actionsDisabled}
            onClick={presenter.addEntry}
          >
            Add note or follow-up
          </button>
        </div>
      </div>
      {presenter.notice && <p role="status">{presenter.notice}</p>}
      {presenter.isLoading && <p role="status">Loading activity…</p>}
      {presenter.loadError && (
        <div className="alert" role="alert">
          <p>{presenter.loadError}</p>
          <button
            type="button"
            disabled={isDisabled || presenter.isBusy || presenter.isLoading}
            onClick={() => { void presenter.load(); }}
          >
            Retry loading
          </button>
        </div>
      )}
      {presenter.editor && (
        <div ref={editorRef} tabIndex={-1} className="activity-editor" aria-label="Activity editor">
          {presenter.editor.type === 'interview' ? (
            <InterviewForm
              values={presenter.editor.values} errors={presenter.fieldErrors} error={presenter.saveError}
              isBusy={presenter.isBusy || presenter.isLoading || isDisabled} onChange={presenter.changeInterview}
              onSave={() => { void presenter.save(); }} onCancel={presenter.cancelEditor}
            />
          ) : (
            <EntryForm
              values={presenter.editor.values} errors={presenter.fieldErrors} error={presenter.saveError}
              isEditing={presenter.editor.id !== null} isBusy={presenter.isBusy || presenter.isLoading || isDisabled}
              onChange={presenter.changeEntry} onSave={() => { void presenter.save(); }} onCancel={presenter.cancelEditor}
            />
          )}
        </div>
      )}
      {presenter.bundle && !presenter.loadError && !presenter.isLoading && (
        <>
          <h3>Interviews</h3>
          {presenter.bundle.interviews.length === 0 && <p>No interviews saved.</p>}
          <ul className="interview-list">
            {presenter.bundle.interviews.map((interview) => (
              <li key={interview.id}>
                <div>
                  <strong>{interview.title}</strong>
                  <span className="badge">{interview.status}</span>
                  {interview.round && <span className="badge">{interview.round} round</span>}
                  <p>{interview.localDate} {interview.localTime} · {interview.timeZone} (UTC{interview.utcOffset})</p>
                  {interview.notes && <p className="preserve-text">{interview.notes}</p>}
                </div>
                <button
                  type="button"
                  className="secondary"
                  disabled={actionsDisabled}
                  onClick={() => presenter.editInterview(interview)}
                >
                  Edit interview
                </button>
              </li>
            ))}
          </ul>
          <h3>Activity timeline</h3>
          <p className="activity-help">
            Times shown in {Intl.DateTimeFormat().resolvedOptions().timeZone}. System events are read-only.
            History starts when this feature is enabled; earlier edits are not reconstructed.
          </p>
          {timeline.length === 0 && <p>No recorded activity or personal notes yet.</p>}
          <ol className="activity-timeline">
            {timeline.map((item) => (
              <li key={item.source + ':' + item.id}>
                <time dateTime={item.occurredAt}>
                  {new Date(item.occurredAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                </time>
                {item.source === 'system' ? (
                  <div><span className="badge">System</span><p>{item.event.summary}</p></div>
                ) : (
                  <div>
                    <span className="badge">{entryKindLabels[item.entry.kind]}</span>
                    <strong>{item.entry.title}</strong>
                    {item.entry.body && <p className="preserve-text">{item.entry.body}</p>}
                    {item.entry.kind !== 'note' && (
                      <p>{item.entry.state} · {item.entry.dueDate ? 'Due ' + item.entry.dueDate : 'No due date'}</p>
                    )}
                    {item.entry.updatedAt !== item.entry.createdAt && <small>Edited after creation</small>}
                    <div className="application-detail-actions">
                      <button
                        type="button"
                        className="secondary"
                        disabled={actionsDisabled}
                        onClick={() => presenter.editEntry(item.entry)}
                      >
                        Edit entry
                      </button>
                      <button
                        type="button"
                        className="danger secondary"
                        disabled={actionsDisabled}
                        onClick={() => presenter.requestDelete(item.entry)}
                      >
                        Delete entry
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </>
      )}
      {presenter.isDiscardOpen && (
        <UnsavedChangesDialog onKeepEditing={presenter.keepEditing} onDiscard={presenter.discardEditor} />
      )}
      {presenter.deleteTarget && (
        <Modal title="Delete this entry?" onCancel={presenter.cancelDelete}>
          <p>Delete {presenter.deleteTarget.title}? This cannot be undone. System history will remain.</p>
          {presenter.saveError && <p className="alert" role="alert">{presenter.saveError}</p>}
          <div className="actions">
            <button
              type="button"
              className="secondary"
              autoFocus
              disabled={presenter.isBusy}
              onClick={presenter.cancelDelete}
            >
              Cancel
            </button>
            <button
              type="button"
              className="danger"
              disabled={presenter.isBusy}
              onClick={() => { void presenter.confirmDelete(); }}
            >
              {presenter.isBusy ? 'Deleting…' : 'Delete entry'}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
