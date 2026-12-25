import type { JSX } from 'react';
import { MasterResumeSelector } from './MasterResumeSelector';
import { languageOptions, type Application } from '../../../../shared/contracts/application';
import { Modal } from '../../../components/ui/Modal';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { type CvDraftPresenter, useCvDraftPresenter } from '../presenters/useCvDraftPresenter';
import './cv.css';

interface CvDraftPanelProps {
  application: Application;
  isDisabled: boolean;
  onGuardChange: (guard: ActivityGuard) => void;
  onOpenBaseCv: () => void;
  showMasterSelector?: boolean;
}

export function CvDraftPanel(props: CvDraftPanelProps): JSX.Element {
  const presenter = useCvDraftPresenter(props.application, props.onGuardChange);
  return <CvDraftContent {...props} presenter={presenter} />;
}

export function CvDraftContent({ application, isDisabled, onOpenBaseCv, presenter, showMasterSelector = true }:
  CvDraftPanelProps & { presenter: CvDraftPresenter }): JSX.Element {
  const busy = isDisabled || presenter.isSaving || presenter.isDeleting || presenter.isSelectingMaster || presenter.isLoading;
  const hasMasterCv = Boolean(!presenter.isMasterUnconfirmed && !presenter.isLoadingMaster && !presenter.selectionError && presenter.baseCv && presenter.baseCv.content.trim().length > 0);

  return (
    <section className="cv-draft-panel" aria-labelledby="cv-draft-heading">
      <div className="cv-draft-heading">
        <div>
          <h2 id="cv-draft-heading">CV draft &amp; fit</h2>
          <p>Assess fit or tailor a job-specific CV draft for {application.position} at {application.company}.</p>
        </div>
        {!presenter.isLoading && !presenter.loadError && !presenter.isEditing && presenter.draft && (
          <div className="cv-draft-actions">
            <button type="button" className="secondary" disabled={busy} onClick={presenter.startEditing}>
              Edit draft
            </button>
            <button
              type="button"
              className="secondary danger"
              disabled={busy}
              onClick={presenter.requestDelete}
            >
              Delete draft
            </button>
          </div>
        )}
      </div>

      {showMasterSelector && <MasterResumeSelector presenter={presenter} disabled={busy} onOpenLibrary={onOpenBaseCv} />}

      {presenter.notice && (
        <div className="notice" role="status">
          <span>{presenter.notice}</span>
          <button type="button" className="secondary" onClick={presenter.dismissNotice}>
            Dismiss
          </button>
        </div>
      )}

      {presenter.isLoading && <p role="status">Loading CV draft…</p>}

      {presenter.loadError && (
        <div className="alert" role="alert">
          <p>{presenter.loadError}</p>
          <button type="button" disabled={presenter.isLoading} onClick={() => { void presenter.load(); }}>
            Retry loading
          </button>
        </div>
      )}

      {!presenter.isLoading && !presenter.loadError && !presenter.isEditing && (
        <>
          {!hasMasterCv ? (
            <div className="cv-workflow-prompt">
              <div>
                <strong>Resume required</strong>
                <p>Select a master with reviewed text before running a fit assessment or creating a text draft.</p>
              </div>
              <button type="button" disabled={busy} onClick={onOpenBaseCv}>
                Manage resume library
              </button>
            </div>
          ) : (
            <div className="cv-workflow-prompt">
              <div>
                <strong>Resume ready · What would you like to do?</strong>
                <p>Run a local keyword fit assessment or tailor a CV draft from your resume.</p>
              </div>
              <div className="cv-draft-actions">
                <button type="button" className="secondary" disabled={busy} onClick={presenter.runFitAssessment}>
                  Fit assessment
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={presenter.draft ? presenter.startEditing : presenter.startCreating}
                >
                  {presenter.draft ? 'Edit tailored CV' : 'Tailor CV'}
                </button>
              </div>
            </div>
          )}

          {presenter.fitAssessment && (
            <div className="cv-fit-card" role="region" aria-label="Local fit assessment">
              <div className="cv-fit-header">
                <div>
                  <strong>{presenter.fitAssessment.scorePercent}% local keyword match</strong>
                  <p className="cv-muted">
                    Based on {presenter.fitAssessment.totalTerms} terms from this application&apos;s position, requirements, and description.
                  </p>
                </div>
                <button type="button" className="secondary" onClick={presenter.clearFitAssessment}>
                  Close
                </button>
              </div>
              {presenter.fitAssessment.totalTerms === 0 ? (
                <p className="cv-muted">Add position requirements or a job description to calculate keyword overlap.</p>
              ) : (
                <div className="cv-fit-terms">
                  <div>
                    <span className="cv-fit-label">Matched in resume ({presenter.fitAssessment.matchedTerms.length})</span>
                    <div className="cv-fit-badges">
                      {presenter.fitAssessment.matchedTerms.length === 0 ? (
                        <span className="cv-muted">None yet</span>
                      ) : presenter.fitAssessment.matchedTerms.map((term) => (
                        <span key={term} className="badge status-offer">{term}</span>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="cv-fit-label">Missing from resume ({presenter.fitAssessment.missingTerms.length})</span>
                    <div className="cv-fit-badges">
                      {presenter.fitAssessment.missingTerms.length === 0 ? (
                        <span className="cv-muted">No missing terms</span>
                      ) : presenter.fitAssessment.missingTerms.map((term) => (
                        <span key={term} className="badge status-interviewing">{term}</span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {presenter.draft ? (
            <div className="cv-draft-readonly">
              <div className="cv-draft-meta">
                <strong>{presenter.draft.title}</strong>
                <span className="badge">{presenter.draft.language}</span>
                {presenter.draft.targetRole && <span className="cv-muted">Role: {presenter.draft.targetRole}</span>}
              </div>
              <pre className="cv-draft-content">{presenter.draft.content}</pre>
              {presenter.draft.notes && (
                <div className="cv-draft-notes">
                  <strong>Notes</strong>
                  <p>{presenter.draft.notes}</p>
                </div>
              )}
            </div>
          ) : (
            <p className="cv-muted">
              No tailored CV draft saved for this application yet.
            </p>
          )}
        </>
      )}

      {!presenter.isLoading && !presenter.loadError && presenter.isEditing && (
        <form
          className="cv-draft-form"
          onSubmit={(event) => {
            event.preventDefault();
            void presenter.save();
          }}
        >
          <div className="cv-draft-grid">
            <label htmlFor="cv-draft-title">
              Draft title *
              <input
                id="cv-draft-title"
                type="text"
                maxLength={200}
                value={presenter.formValues.title}
                disabled={busy}
                onChange={(event) => presenter.changeField('title', event.target.value)}
              />
            </label>
            <label htmlFor="cv-draft-role">
              Target role
              <input
                id="cv-draft-role"
                type="text"
                maxLength={200}
                value={presenter.formValues.targetRole}
                disabled={busy}
                onChange={(event) => presenter.changeField('targetRole', event.target.value)}
              />
            </label>
            <label htmlFor="cv-draft-language">
              Language
              <select
                id="cv-draft-language"
                value={presenter.formValues.language}
                disabled={busy}
                onChange={(event) => presenter.changeField('language', event.target.value as (typeof languageOptions)[number])}
              >
                {languageOptions.map((language) => (
                  <option key={language} value={language}>{language}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="cv-draft-editor-bar">
            <label htmlFor="cv-draft-content">Draft content *</label>
            {hasMasterCv && (
              <button
                type="button"
                className="secondary"
                disabled={busy}
                onClick={presenter.copyFromBaseCv}
              >
                Copy from Resume
              </button>
            )}
          </div>
          <textarea
            id="cv-draft-content"
            rows={12}
            maxLength={60000}
            value={presenter.formValues.content}
            disabled={busy}
            placeholder="Write or tailor your CV content for this application…"
            onChange={(event) => presenter.changeField('content', event.target.value)}
          />

          <label htmlFor="cv-draft-notes">
            Tailoring notes (optional)
            <textarea
              id="cv-draft-notes"
              rows={3}
              maxLength={10000}
              value={presenter.formValues.notes}
              disabled={busy}
              onChange={(event) => presenter.changeField('notes', event.target.value)}
            />
          </label>

          {presenter.saveError && <p className="alert" role="alert">{presenter.saveError}</p>}

          <div className="actions">
            <button type="button" className="secondary" disabled={busy} onClick={presenter.cancelEditing}>
              Cancel
            </button>
            <button type="submit" disabled={busy}>
              {presenter.isSaving ? 'Saving…' : 'Save draft'}
            </button>
          </div>
        </form>
      )}

      {presenter.isDeleteDialogOpen && (
        <Modal
          title="Delete CV draft?"
          onCancel={presenter.cancelDelete}
        >
          <p>This removes the tailored CV draft for this application. Your resume is not affected.</p>
          {presenter.deleteError && <p className="alert" role="alert">{presenter.deleteError}</p>}
          <div className="actions">
            <button type="button" className="secondary" disabled={presenter.isDeleting} onClick={presenter.cancelDelete}>
              Cancel
            </button>
            <button type="button" className="danger" disabled={presenter.isDeleting} onClick={() => { void presenter.confirmDelete(); }}>
              {presenter.isDeleting ? 'Deleting…' : 'Delete draft'}
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}

