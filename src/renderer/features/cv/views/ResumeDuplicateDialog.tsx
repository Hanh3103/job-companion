import type { JSX } from 'react';
import type { DuplicateMasterSummary } from '../../../../shared/contracts/resumeDuplicates';
import { Modal } from '../../../components/ui/Modal';
import { fileDescription } from '../models/resumeLibraryPresentation';
import {
  duplicateDeletionCount,
  duplicateDeletionWarnings,
  duplicateEvidenceLabels,
  duplicateGroupBlockMessage,
  duplicateSelectionIsReady,
  duplicatesToDelete,
  retainedDuplicateMaster,
  type DuplicateGroupReview,
} from '../models/resumeDuplicatesPresentation';
import type { ResumeDuplicatesPresenter } from '../presenters/useResumeDuplicatesPresenter';

function formatUpdatedDate(value: string): string {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function DuplicateMasterDetails({ master }: { master: DuplicateMasterSummary }): JSX.Element {
  return (
    <span className="duplicate-master-details">
      <span className="duplicate-master-heading">
        <span className="duplicate-master-title">
          <strong>{master.title}</strong>
          <span className={'resume-source-pill' + (master.archived ? ' is-neutral' : '')}>
            {master.archived ? 'Archived' : 'Active'}
          </span>
        </span>
        <span className="duplicate-usage">
          Used in {master.usageCount} {master.usageCount === 1 ? 'app' : 'apps'}
        </span>
      </span>
      <span className="duplicate-master-meta">Updated {formatUpdatedDate(master.updatedAt)}</span>
      <span className="duplicate-master-meta">
        {master.file ? master.file.name + ' · ' + fileDescription(master.file) : 'No PDF attached'}
      </span>
      <span className="duplicate-master-pills">
        <span className={'resume-source-pill' + (master.hasLatex ? '' : ' is-neutral')}>
          {master.hasLatex ? 'LaTeX saved' : 'No LaTeX'}
        </span>
        <span className={'resume-source-pill' + (master.hasText ? '' : ' is-neutral')}>
          {master.hasText ? 'Reviewed text available' : 'No reviewed text'}
        </span>
      </span>
    </span>
  );
}

function DuplicateEvidence({ group }: { group: DuplicateGroupReview }): JSX.Element {
  return (
    <span className="duplicate-group-evidence">
      {duplicateEvidenceLabels(group.evidence).map(label => (
        <span className="resume-source-pill" key={label}>{label}</span>
      ))}
    </span>
  );
}

function dialogTitle(presenter: ResumeDuplicatesPresenter): string {
  if (presenter.isLoading) return 'Detecting duplicate master resumes';
  if (!presenter.hasResult) return 'Detect duplicate master resumes';
  if (presenter.step === 'results') return 'Duplicate master resumes';
  if (presenter.step === 'retained') return 'Choose one master to retain';
  return 'Confirm duplicate cleanup';
}

export function ResumeDuplicateDialog({ presenter }: { presenter: ResumeDuplicatesPresenter }): JSX.Element {
  const confirmedGroups = presenter.groups.filter(group => group.confirmed);
  const deletionCount = duplicateDeletionCount(presenter.groups);

  function renderLoading(): JSX.Element {
    return (
      <div className="duplicate-resume-dialog" aria-busy="true">
        <p role="status">Scanning saved PDF content and reviewed text locally…</p>
        <p>Detection is read-only. Nothing is deleted until you confirm each group, choose one retained master per group, and confirm the final deletion summary.</p>
        <div className="actions">
          <button type="button" className="secondary" disabled>Cancel</button>
        </div>
      </div>
    );
  }

  function renderInitialError(): JSX.Element {
    return (
      <div className="duplicate-resume-dialog" aria-busy={presenter.isBusy}>
        {presenter.error && <p className="alert" role="alert">{presenter.error}</p>}
        <p>Detection is read-only and does not change saved master resumes. Retry detection or close this dialog.</p>
        <div className="actions">
          <button type="button" className="secondary" disabled={presenter.isBusy} onClick={presenter.cancel}>Close</button>
          <button type="button" disabled={presenter.isBusy} onClick={() => { void presenter.retryScan(); }}>Retry detection</button>
        </div>
      </div>
    );
  }

  function renderResults(): JSX.Element {
    return (
      <div className="duplicate-resume-dialog" aria-busy={presenter.isBusy}>
        <p>Detection is read-only. Groups match exact stored PDF content or identical normalized reviewed text. Matching titles, filenames, or filename plus size are not treated as duplicate content. Empty or very short reviewed text is ignored, and archived masters are included.</p>
        <p>Confirm the duplicate groups you want to resolve, then choose one master to retain per group. Only unused non-retained duplicates can be deleted after a final confirmation.</p>
        {presenter.error && <p className="alert" role="alert">{presenter.error}</p>}
        {presenter.groups.length === 0 ? (
          <p className="resume-library-empty">No duplicate master resumes were found.</p>
        ) : (
          <div className="duplicate-groups">
            {presenter.groups.map((group, index) => (
              <article className="duplicate-group" key={group.key}>
                <header className="duplicate-group-header">
                  <label className="duplicate-group-confirm">
                    <input
                      type="checkbox"
                      checked={group.confirmed}
                      disabled={presenter.isBusy}
                      onChange={event => presenter.toggleGroup(group.key, event.target.checked)}
                    />
                    <span>Confirm duplicate group {index + 1} ({group.masters.length} masters)</span>
                  </label>
                  <DuplicateEvidence group={group} />
                </header>
                <p>Confirm this group to choose one master to keep and remove the other unused masters.</p>
                <ul className="duplicate-master-list">
                  {group.masters.map(master => (
                    <li className="duplicate-master-row" key={master.id}>
                      <DuplicateMasterDetails master={master} />
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        )}
        <div className="actions">
          <button type="button" className="secondary" disabled={presenter.isBusy} onClick={presenter.cancel}>Cancel</button>
          {presenter.groups.length > 0 && (
            <button
              type="button"
              disabled={presenter.isBusy || !presenter.groups.some(group => group.confirmed)}
              onClick={presenter.confirmGroups}
            >
              Confirm selected groups
            </button>
          )}
        </div>
      </div>
    );
  }

  function renderRetained(): JSX.Element {
    return (
      <div className="duplicate-resume-dialog" aria-busy={presenter.isBusy}>
        <p>Choose exactly one master to retain in each confirmed group. The retained master keeps its title, reviewed text, notes, LaTeX, PDF, archive state, and application links unchanged.</p>
        {presenter.error && <p className="alert" role="alert">{presenter.error}</p>}
        {confirmedGroups.map((group, index) => {
          const retained = retainedDuplicateMaster(group);
          const blockMessage = duplicateGroupBlockMessage(group);
          const deleteCount = duplicatesToDelete(group).length;
          return (
            <fieldset className="duplicate-group duplicate-retain-group" key={group.key}>
              <legend>Group {index + 1} · choose one retained master</legend>
              <DuplicateEvidence group={group} />
              {group.masters.map(master => (
                <label className="duplicate-master-option" key={master.id}>
                  <input
                    type="radio"
                    name={'duplicate-retain-' + group.key}
                    value={master.id}
                    checked={group.retainedId === master.id}
                    disabled={presenter.isBusy}
                    aria-label={'Retain ' + master.title}
                    onChange={() => presenter.setRetained(group.key, master.id)}
                  />
                  <DuplicateMasterDetails master={master} />
                </label>
              ))}
              {retained?.archived && (
                <p className="alert" role="alert">The retained master is archived. It will stay archived; existing application links remain unchanged.</p>
              )}
              {blockMessage && <p className="alert" role="alert">{blockMessage}</p>}
              {retained && !blockMessage && (
                <p>Final confirmation will delete {deleteCount} unused non-retained {deleteCount === 1 ? 'master' : 'masters'} in this group.</p>
              )}
            </fieldset>
          );
        })}
        <div className="actions">
          <button type="button" className="secondary" disabled={presenter.isBusy} onClick={presenter.backToResults}>Back</button>
          <button type="button" className="secondary" disabled={presenter.isBusy} onClick={presenter.cancel}>Cancel</button>
          <button
            type="button"
            disabled={presenter.isBusy || !duplicateSelectionIsReady(presenter.groups)}
            onClick={presenter.reviewDeletion}
          >
            Review deletion summary
          </button>
        </div>
      </div>
    );
  }

  function renderConfirm(): JSX.Element {
    const warnings = confirmedGroups.flatMap(group => duplicateDeletionWarnings(group));
    return (
      <div className="duplicate-resume-dialog" aria-busy={presenter.isBusy}>
        <p>Review the final deletion summary. Only the unused non-retained duplicates listed below are deleted. Retained masters and application links are not changed. This cannot be undone.</p>
        {presenter.error && <p className="alert" role="alert">{presenter.error}</p>}
        <div className="duplicate-confirm-summary">
          {confirmedGroups.map((group, index) => {
            const retained = retainedDuplicateMaster(group);
            if (!retained) return null;
            const duplicates = duplicatesToDelete(group);
            return (
              <section className="duplicate-confirm-group" key={group.key}>
                <h3>Group {index + 1}: keep “{retained.title}” ({retained.archived ? 'archived' : 'active'})</h3>
                <p>
                  Retained master: {retained.file ? retained.file.name + ' · ' + fileDescription(retained.file) : 'No PDF attached'}
                  {' · '}Used in {retained.usageCount} {retained.usageCount === 1 ? 'app' : 'apps'}
                </p>
                <ul>
                  {duplicates.map(duplicate => (
                    <li key={duplicate.id}>
                      Delete “{duplicate.title}” · {duplicate.file ? duplicate.file.name + ' · ' + fileDescription(duplicate.file) : 'No PDF attached'}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        {warnings.length > 0 && (
          <section className="duplicate-warnings" aria-label="Cleanup warnings">
            <h3>Warnings</h3>
            <ul>
              {warnings.map((warning, index) => <li key={index}>{warning}</li>)}
            </ul>
          </section>
        )}
        <p>Deleting a duplicate also removes its stored PDF copy. No application links, reviewed text, notes, LaTeX, archive state, or dates are changed on retained masters.</p>
        <div className="actions">
          <button type="button" className="secondary" disabled={presenter.isBusy} onClick={presenter.backToRetained}>Back</button>
          <button type="button" className="secondary" disabled={presenter.isBusy} onClick={presenter.cancel}>Cancel</button>
          <button
            type="button"
            className="danger"
            disabled={presenter.isBusy || deletionCount === 0}
            onClick={() => { void presenter.deleteDuplicates(); }}
          >
            {presenter.isDeleting ? 'Deleting…' : `Delete ${deletionCount} duplicate ${deletionCount === 1 ? 'master' : 'masters'}`}
          </button>
        </div>
      </div>
    );
  }

  let content: JSX.Element;
  if (presenter.isLoading) content = renderLoading();
  else if (!presenter.hasResult) content = renderInitialError();
  else if (presenter.step === 'results') content = renderResults();
  else if (presenter.step === 'retained') content = renderRetained();
  else content = renderConfirm();

  return (
    <Modal title={dialogTitle(presenter)} onCancel={presenter.cancel}>
      {content}
    </Modal>
  );
}
