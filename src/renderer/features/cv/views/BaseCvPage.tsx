import type { JSX } from 'react';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { useBaseCvPresenter } from '../presenters/useBaseCvPresenter';
import './cv.css';

interface BaseCvPageProps {
  isDisabled: boolean;
  onGuardChange: (guard: ActivityGuard) => void;
}

export function BaseCvPage({ isDisabled, onGuardChange }: BaseCvPageProps): JSX.Element {
  const presenter = useBaseCvPresenter(onGuardChange);
  const busy = isDisabled || presenter.isSaving;

  return (
    <section className="cv-page" aria-label="Resume">
      {presenter.notice && (
        <div className="notice" role="status">
          <span>{presenter.notice}</span>
          <button type="button" className="secondary" onClick={presenter.dismissNotice}>
            Dismiss
          </button>
        </div>
      )}

      {presenter.isLoading && <p role="status">Loading resume…</p>}

      {presenter.loadError && (
        <div className="alert" role="alert">
          <p>{presenter.loadError}</p>
          <button type="button" disabled={presenter.isLoading} onClick={() => { void presenter.load(); }}>
            Retry loading
          </button>
        </div>
      )}

      {!presenter.isLoading && !presenter.loadError && (
        <form
          className="cv-form"
          onSubmit={(event) => {
            event.preventDefault();
            void presenter.save();
          }}
        >
          <div className="form-heading">
            <div>
              <h2>Resume text</h2>
              <p>Stored locally only. Used as your base resume for fit assessments and per-application drafts.</p>
            </div>
          </div>

          <div className="cv-section cv-fields">
            <label htmlFor="base-cv-content">
              Resume content
              <textarea
                id="base-cv-content"
                rows={14}
                maxLength={60000}
                value={presenter.formValues.content}
                disabled={busy}
                placeholder="Paste or write your resume text here…"
                onChange={(event) => presenter.changeContent(event.target.value)}
              />
            </label>
            <label htmlFor="base-cv-notes">
              Personal notes (optional)
              <textarea
                id="base-cv-notes"
                rows={4}
                maxLength={10000}
                value={presenter.formValues.notes}
                disabled={busy}
                placeholder="Notes on versions, highlights, or languages…"
                onChange={(event) => presenter.changeNotes(event.target.value)}
              />
            </label>
          </div>

          {presenter.saveError && <p className="alert" role="alert">{presenter.saveError}</p>}

          <footer>
            {presenter.isDirty && (
              <button type="button" className="secondary" disabled={busy} onClick={presenter.discard}>
                Discard changes
              </button>
            )}
            <button type="submit" disabled={busy}>
              {presenter.isSaving ? 'Saving…' : 'Save Resume'}
            </button>
          </footer>
        </form>
      )}
    </section>
  );
}

