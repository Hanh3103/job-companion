import { useState, type JSX } from 'react';
import { providerNames, type AiConfiguration } from '../../../../shared/contracts/aiSettings';
import type { AiSettingsPresenter } from '../presenters/useAiSettingsPresenter';
import { Icon } from '../../../components/ui/Icon';

export function CredentialInput({ id, value, disabled, onChange }: {
  id: string; value: string; disabled: boolean; onChange: (value: string) => void;
}): JSX.Element {
  const [revealed, setRevealed] = useState(false);
  return <div className="ai-credential-input">
    <input id={id} type={revealed ? 'text' : 'password'} value={value}
      autoComplete="new-password" spellCheck={false} maxLength={4096} disabled={disabled}
      onChange={event => onChange(event.target.value)} onBlur={() => setRevealed(false)} />
    <button type="button" className="secondary" disabled={disabled} aria-pressed={revealed}
      onBlur={() => setRevealed(false)} onClick={() => setRevealed(previous => !previous)}>
      {revealed ? 'Hide new input' : 'Show new input'}
    </button>
  </div>;
}

export function CloudProviderCard({ configuration, presenter }: {
  configuration: Extract<AiConfiguration, { kind: 'cloud' }>;
  presenter: AiSettingsPresenter;
}): JSX.Element {
  const change = presenter.secretChanges[configuration.id];
  const saved = Boolean(presenter.snapshot?.credentials[configuration.id]);
  const replacing = change?.action === 'replace';
  const disabled = presenter.isBusy || presenter.isLoading || Boolean(presenter.snapshot?.demoMode);
  const active = presenter.snapshot?.activeId === configuration.id;
  const draftModel = presenter.modelDrafts[configuration.id];
  const models = [...new Set([
    presenter.snapshot?.configurations.find(item => item.id === configuration.id)?.model,
    configuration.model,
  ].filter((value): value is string => Boolean(value)))];
  return <section className={'ai-card' + (active ? ' ai-card-active' : '')} aria-label={providerNames[configuration.provider]}>
    <div className="ai-card-heading">
      <h3>{providerNames[configuration.provider]}</h3>
      {active && <span className="ai-pill">Active · not a live connection</span>}
    </div>
    <p className="ai-muted" role="status">{presenter.credentialStatus(configuration)}</p>
    <label htmlFor={`model-${configuration.id}`}>Model</label>
    <div className="ai-control-row">
      <select id={`model-${configuration.id}`} disabled={disabled}
        value={draftModel !== undefined ? '__custom__' : configuration.model}
        onChange={event => {
          if (event.target.value === '__custom__') presenter.startCustomModel(configuration.id);
          else presenter.changeConfiguration({ ...configuration, model: event.target.value });
        }}>
        <option value="">Choose a model</option>
        {models.map(model => <option key={model} value={model}>{model}</option>)}
        <option value="__custom__">+ Custom model ID…</option>
      </select>
      <button type="button" className="secondary" disabled={disabled || active || !configuration.model}
        onClick={() => { void presenter.connect(configuration.id); }}>Connect</button>
    </div>
    {draftModel !== undefined && <div className="ai-custom-model">
      <label htmlFor={`custom-${configuration.id}`}>Custom model identifier</label>
      <input id={`custom-${configuration.id}`} value={draftModel} maxLength={128} disabled={disabled}
        onChange={event => presenter.changeCustomModel(configuration.id, event.target.value)} />
      <div className="ai-actions">
        <button type="button" disabled={disabled} onClick={() => presenter.commitCustomModel(configuration.id)}>Add model</button>
        <button type="button" className="secondary" disabled={disabled} onClick={() => presenter.cancelCustomModel(configuration.id)}>Cancel</button>
      </div>
    </div>}
    {saved && !replacing ? <div className="ai-saved-key" aria-label="Saved key, value unavailable">
      <span aria-hidden="true">••••••••••••</span><Icon name="shield" size={16} /><span>Encrypted</span>
    </div> : <>
      <label htmlFor={`key-${configuration.id}`}>{saved ? 'Replacement API key' : 'API key'}</label>
      <CredentialInput id={`key-${configuration.id}`} value={replacing ? change.value : ''}
        disabled={disabled} onChange={value => presenter.changeSecret(configuration.id, value)} />
    </>}
    <div className="ai-actions">
      {saved && !replacing && <button type="button" className="secondary" disabled={disabled}
        onClick={() => presenter.changeSecret(configuration.id, '')}>Replace</button>}
      {(replacing || change?.action === 'remove') && <button type="button" className="secondary" disabled={disabled}
        onClick={() => presenter.cancelReplacement(configuration.id)}>Cancel {change.action === 'remove' ? 'deletion' : 'replacement'}</button>}
      {saved && <button type="button" className="secondary" disabled={disabled || change?.action === 'remove'}
        onClick={() => presenter.requestRemoveSecret(configuration.id)}>Delete key</button>}
      <button type="button" className="secondary" disabled={disabled || draftModel !== undefined}
        onClick={() => presenter.requestProbe(configuration)}>Test connection</button>
    </div>
    {presenter.testMessages[configuration.id] && <p role="status">{presenter.testMessages[configuration.id]}</p>}
    {configuration.provider === 'opencode' && <p className="ai-muted">OpenCode-hosted inference uses its own key, billing, retention, and upstream routing. Direct-provider keys are never reused here.</p>}
  </section>;
}
