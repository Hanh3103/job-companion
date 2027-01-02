import type { JSX } from 'react';
import { Icon } from '../../../components/ui/Icon';
import type { TailoringSuggestion } from '../../../../shared/contracts/resumeAi';
import type { TailorResumePresenter } from '../presenters/useTailorResumePresenter';
import { TailorResumeConsentDialog } from './TailorResumeConsentDialog';

interface TailorResumePanelProps {
  presenter: TailorResumePresenter;
  isDisabled: boolean;
  onOpenAiSettings?: () => void;
}

function actionClassName(action: TailoringSuggestion['action']): string {
  if (action === 'Add') return 'resume-action-badge resume-action-add';
  if (action === 'Rewrite') return 'resume-action-badge resume-action-rewrite';
  return 'resume-action-badge resume-action-remove';
}

export function TailorResumePanel({ presenter, isDisabled, onOpenAiSettings }: TailorResumePanelProps): JSX.Element {
  const disabled = isDisabled || presenter.isLoading || presenter.isSaving || presenter.isTailoring;
  const aiConnected = presenter.aiConnected === true;
  const disconnected = presenter.aiConnected === false;
  const editCountLabel = `${presenter.pendingCount} ${presenter.pendingCount === 1 ? 'edit' : 'edits'} to make`;

  return (
    <div className="resume-tailor-grid">
      {presenter.inputSummary && <div className="resume-tailor-input-summary" role="status">{presenter.inputSummary}</div>}
      <section className="resume-tailor-suggestions" aria-label="AI Tailoring Suggestions">
        <header className="resume-tailor-suggestions-header">
          <div className="resume-tailor-title-row">
            <h3>AI Tailoring Suggestions</h3>
            <span className={'resume-tailor-count-pill' + (disconnected ? ' is-disconnected' : '')} role="status">
              {disconnected ? 'Disconnected' : aiConnected ? editCountLabel : 'Checking connection…'}
            </span>
          </div>
          <button type="button" className="resume-tailor-ai-button" disabled={disabled || !presenter.canTailor} onClick={() => void presenter.openTailorConsent()}>
            <Icon name="auto_awesome" size={16} />
            {presenter.isTailoring ? 'Generating suggestions…' : presenter.hasGenerated ? 'Regenerate AI suggestions' : 'Generate AI suggestions'}
          </button>
          <p>Apply targeted improvements directly into your tailoring pane on the right.</p>
          {presenter.suggestionSourceLabel && <p className="resume-tailor-source">AI suggestions from {presenter.suggestionSourceLabel}</p>}
        </header>

        {presenter.isTailoring ? (
          <div className="resume-tailor-empty" role="status">
            <p>Generating AI suggestions…</p>
            <button type="button" className="secondary" onClick={presenter.cancelTailor}>Cancel</button>
          </div>
        ) : disconnected ? (
          <div className="resume-tailor-empty resume-tailor-disconnected" role="note">
            <Icon name="cloud_off" size={24} />
            <h4>AI model is disconnected</h4>
            <p>Connect a model to generate suggestions. You can still edit and save your tailored draft.</p>
            <div className="resume-tailor-connection-actions">
              <button type="button" className="resume-tailor-settings-button" disabled={disabled || !onOpenAiSettings} onClick={onOpenAiSettings}>
                <Icon name="settings" size={16} />Open AI Settings
              </button>
              <button type="button" className="resume-tailor-reset-button" disabled={presenter.isCheckingConnection} onClick={() => void presenter.retryAiConnection()}>
                <Icon name="refresh" size={16} />{presenter.isCheckingConnection ? 'Checking connection…' : 'Retry connection'}
              </button>
            </div>
          </div>
        ) : !aiConnected ? (
          <p className="resume-tailor-empty" role="status">Checking AI connection…</p>
        ) : presenter.suggestions.length === 0 ? (
          <p className="resume-tailor-empty">No AI tailoring suggestions yet. Use Generate AI suggestions to compare your current Tailoring Pane text with this job.</p>
        ) : (
          <ul className="resume-suggestion-list">
            {presenter.suggestions.map((suggestion) => {
              const isApplied = presenter.appliedIds.includes(suggestion.id);
              return (
                <li key={suggestion.id} className="resume-suggestion-card">
                  <span className={actionClassName(suggestion.action)}>{suggestion.action}</span>
                  {suggestion.title && <h4 className="resume-suggestion-title">{suggestion.title}</h4>}
            <p>{suggestion.detail}</p>
                  <div className="resume-suggestion-actions">
                    <button type="button" className={'resume-suggestion-apply' + (isApplied ? ' is-applied' : '')} disabled={disabled || isApplied} onClick={() => presenter.applySuggestion(suggestion.id)}>
                      {isApplied ? 'Applied' : 'Apply'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="resume-tailor-pane" aria-label="Tailoring Pane">
        <header className="resume-tailor-pane-header">
          <div><h3>Tailoring Pane</h3><p>Edit the resume text for this position, then save the tailored draft.</p></div>
          <span className={`resume-tailor-status is-${presenter.statusTone}`}>{presenter.statusLabel}</span>
        </header>
        <label className="resume-tailor-editor">
          <span>Tailored resume text</span>
          <textarea className="resume-tailor-textarea" rows={16} maxLength={60000} disabled={disabled} value={presenter.text} placeholder="Tailor your resume text for this position…" onChange={(event) => presenter.changeText(event.target.value)} />
        </label>
        {presenter.tailorError && <p className="resume-tailor-error" role="alert">{presenter.tailorError}</p>}
        {presenter.saveError && <p className="resume-tailor-error" role="alert">{presenter.saveError}</p>}
        <div className="resume-tailor-footer">
          <div className="resume-tailor-footer-right">
            <button type="button" className="resume-tailor-reset-button" disabled={disabled} onClick={presenter.reset}><Icon name="restart_alt" size={16} />Reset</button>
            <button type="button" className="resume-tailor-save-button" disabled={disabled || !presenter.canSave} onClick={() => void presenter.save()}><Icon name="save" size={16} />Save tailored draft</button>
          </div>
        </div>
      </section>
      {presenter.isConsentOpen && presenter.consentPreview && (
        <TailorResumeConsentDialog preview={presenter.consentPreview} options={presenter.consentOptions} resumeText={presenter.consentText} focusInstructions={presenter.focusInstructions} error={presenter.tailorError} isSending={disabled} onChangeText={presenter.setConsentText} onChangeFocus={presenter.setFocusInstructions} onSetOption={presenter.setConsentOption} onCancel={presenter.closeTailorConsent} onConfirm={() => { void presenter.executeTailor(); }} />
      )}
    </div>
  );
}
