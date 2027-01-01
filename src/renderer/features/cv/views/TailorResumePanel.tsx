import type { JSX } from 'react';
import { Icon } from '../../../components/ui/Icon';
import { AiDisconnectedBanner } from '../../settings/views/AiDisconnectedBanner';
import type { TailoringSuggestion } from '../../../../shared/contracts/resumeAi';
import type { TailorResumePresenter } from '../presenters/useTailorResumePresenter';
import { TailorResumeConsentDialog } from './TailorResumeConsentDialog';

interface TailorResumePanelProps {
  presenter: TailorResumePresenter;
  isDisabled: boolean;
}

function actionClassName(action: TailoringSuggestion['action']): string {
  if (action === 'Add') return 'resume-action-badge resume-action-add';
  if (action === 'Rewrite') return 'resume-action-badge resume-action-rewrite';
  return 'resume-action-badge resume-action-remove';
}

export function TailorResumePanel({ presenter, isDisabled }: TailorResumePanelProps): JSX.Element {
  const disabled = isDisabled || presenter.isLoading || presenter.isSaving || presenter.isTailoring;
  const editCountLabel = `${presenter.pendingCount} ${presenter.pendingCount === 1 ? 'edit' : 'edits'} to make`;

  function handleTextChange(value: string): void {
    presenter.changeText(value);
  }

  const aiConnected = presenter.aiConnected === true;

  return (
    <div className="resume-tailor-grid">
      {!aiConnected && (
        <div className="resume-tailor-ai-banner">
          <AiDisconnectedBanner />
        </div>
      )}

      <section className="resume-tailor-suggestions" aria-label="AI Tailoring Suggestions">
        <header className="resume-tailor-suggestions-header">
          <div className="resume-tailor-title-row">
            <h3>AI Tailoring Suggestions</h3>
            {aiConnected && presenter.suggestions.length > 0 && (
              <span className="resume-tailor-count-pill">{editCountLabel}</span>
            )}
          </div>
          <p>Apply targeted improvements directly into your tailoring pane on the right.</p>
          {presenter.suggestionSourceLabel && (
            <p className="resume-tailor-source">
              AI suggestions from {presenter.suggestionSourceLabel}
            </p>
          )}
        </header>

        {presenter.isTailoring ? (
          <div className="resume-tailor-empty" role="status">
            <p>Generating AI suggestions…</p>
            <button type="button" className="secondary" onClick={presenter.cancelTailor}>
              Cancel
            </button>
          </div>
        ) : !aiConnected ? (
          <p className="resume-tailor-empty">
            AI tailoring suggestions are unavailable while the AI connection is disconnected.
          </p>
        ) : presenter.suggestions.length === 0 ? (
          <p className="resume-tailor-empty">
            No AI tailoring suggestions yet. Use Generate AI suggestion to compare your resume with
            this job.
          </p>
        ) : (
          <>
            <ul className="resume-suggestion-list">
              {presenter.suggestions.map((suggestion) => {
                const isApplied = presenter.appliedIds.includes(suggestion.id);
                return (
                  <li key={suggestion.id} className="resume-suggestion-card">
                    <span className={actionClassName(suggestion.action)}>{suggestion.action}</span>
                    <p>{suggestion.detail}</p>
                    <div className="resume-suggestion-actions">
                      <button
                        type="button"
                        className={'resume-suggestion-apply' + (isApplied ? ' is-applied' : '')}
                        disabled={disabled || isApplied}
                        onClick={() => presenter.applySuggestion(suggestion.id)}
                      >
                        {isApplied ? 'Applied' : 'Apply'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {presenter.pendingCount > 0 && (
              <button
                type="button"
                className="secondary resume-suggestion-apply-all"
                disabled={disabled}
                onClick={presenter.applyAllPending}
              >
                Apply all {presenter.pendingCount} remaining
              </button>
            )}
          </>
        )}
      </section>

      <section className="resume-tailor-pane" aria-label="Tailoring Pane">
        <header className="resume-tailor-pane-header">
          <div>
            <h3>Tailoring Pane</h3>
            <p>Edit the resume text for this position, then save the tailored draft.</p>
          </div>
          <span className={`resume-tailor-status is-${presenter.statusTone}`}>
            {presenter.statusLabel}
          </span>
        </header>

        <label className="resume-tailor-editor">
          <span>Tailored resume text</span>
          <textarea
            className="resume-tailor-textarea"
            rows={16}
            maxLength={60000}
            disabled={disabled}
            value={presenter.text}
            placeholder="Tailor your resume text for this position…"
            onChange={(event) => handleTextChange(event.target.value)}
          />
        </label>

        {presenter.tailorError && (
          <p className="resume-tailor-error" role="alert">{presenter.tailorError}</p>
        )}

        {presenter.saveError && (
          <p className="resume-tailor-error" role="alert">{presenter.saveError}</p>
        )}

        <div className="resume-tailor-footer">
          <button
            type="button"
            className="resume-tailor-ai-button"
            disabled={disabled || !presenter.canTailor}
            onClick={() => void presenter.openTailorConsent()}
          >
            <Icon name="auto_awesome" size={16} />
            {presenter.isTailoring ? 'Generating suggestions…' : 'Generate AI suggestion'}
          </button>
          <div className="resume-tailor-footer-right">
            <button
              type="button"
              className="resume-tailor-reset-button"
              disabled={disabled}
              onClick={presenter.reset}
            >
              <Icon name="restart_alt" size={16} />
              Reset
            </button>
            <button
              type="button"
              className="resume-tailor-save-button"
              disabled={disabled || !presenter.canSave}
              onClick={() => void presenter.save()}
            >
              <Icon name="save" size={16} />
              Save tailored draft
            </button>
          </div>
        </div>
      </section>

      {presenter.isConsentOpen && presenter.consentPreview && (
        <TailorResumeConsentDialog
          preview={presenter.consentPreview}
          options={presenter.consentOptions}
          isSending={presenter.isTailoring}
          onSetOption={presenter.setConsentOption}
          onCancel={presenter.closeTailorConsent}
          onConfirm={() => { void presenter.executeTailor(); }}
        />
      )}
    </div>
  );
}
