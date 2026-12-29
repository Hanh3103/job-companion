import type { JSX } from 'react';
import { localRuntimes } from '../../../../shared/contracts/aiSettings';
import type { AiSettingsPresenter } from '../presenters/useAiSettingsPresenter';
import { CredentialInput } from './CloudProviderCard';
import { Icon } from '../../../components/ui/Icon';

const runtimeUrls = {
  Ollama: 'http://localhost:11434/v1',
  'LM Studio': 'http://localhost:1234/v1',
  'llama.cpp': 'http://localhost:8080/v1',
  'OpenAI-compatible': 'http://localhost:8000/v1',
};

export function LocalModelSettings({ presenter }: { presenter: AiSettingsPresenter }): JSX.Element {
  const disabled = presenter.isBusy || presenter.isLoading || Boolean(presenter.snapshot?.demoMode);
  return <div className="ai-local-settings">
    <form className="ai-card" onSubmit={event => { event.preventDefault(); presenter.stageLocal(); }}>
      <div className="ai-form-grid">
        <label>Local runtime
          <select value={presenter.local.runtime} disabled={disabled} onChange={event => {
            const runtime = localRuntimes.find(item => item === event.target.value);
            if (runtime) presenter.changeLocal({ ...presenter.local, runtime, baseUrl: runtimeUrls[runtime] });
          }}>{localRuntimes.map(runtime => <option key={runtime} value={runtime}>{runtime}</option>)}</select>
        </label>
        <label>Model identifier
          <input className="ai-endpoint" placeholder="Type any model ID, e.g. llama3.3:latest" value={presenter.local.model} list="ai-discovered-models" maxLength={128} disabled={disabled}
            onChange={event => presenter.changeLocal({ ...presenter.local, model: event.target.value })} />
          <datalist id="ai-discovered-models">{presenter.models.map(model => <option key={model} value={model} />)}</datalist>
        </label>
      </div>
      <div className="ai-form-grid">
      <label>Endpoint base URL
        <input className="ai-endpoint" placeholder="http://localhost:11434/v1" type="url" value={presenter.local.baseUrl} maxLength={512} disabled={disabled}
          onChange={event => presenter.changeLocal({ ...presenter.local, baseUrl: event.target.value })} />
      </label>
      <div className="ai-token-field"><label htmlFor="ai-local-token">Optional local token</label>
      <CredentialInput id="ai-local-token" value={presenter.localToken} disabled={disabled}
        onChange={presenter.changeLocalToken} />
      </div></div>
      <p className="ai-muted">Only localhost and approved ports with /v1 are accepted. A local endpoint may log or forward requests; it is not a verified offline guarantee.</p>
      <p className="ai-muted">Memory only. Re-enter after restarting Job Companion. Tokens are never saved to disk.</p>
      <label className="ai-checkbox"><input type="checkbox" checked={presenter.local.requiresToken} disabled={disabled}
        onChange={event => presenter.changeLocal({ ...presenter.local, requiresToken: event.target.checked })} />This endpoint requires a token</label>
      <div className="ai-actions">
        <button type="button" className="secondary" disabled={disabled}
          onClick={() => presenter.requestProbe(presenter.local, true, true)}><Icon name="replace" size={16} />Fetch models</button>
        <button type="button" className="secondary" disabled={disabled}
          onClick={() => presenter.requestProbe(presenter.local, false, true)}>Test endpoint</button>
        <button type="submit" className="ai-local-add" disabled={disabled}>{presenter.editingLocalId ? 'Stage local changes' : 'Add local model'}</button>
        <button type="button" className="secondary" disabled={disabled} onClick={presenter.cancelLocal}>Cancel local edit</button>
      </div>
      {presenter.testMessages[presenter.local.id] && <p role="status">{presenter.testMessages[presenter.local.id]}</p>}
    </form>
    <h3>Configured local models</h3>
    {presenter.configurations.filter(item => item.kind === 'local').length === 0 && <p className="ai-empty-models">No local models configured yet. Add an Ollama or LM Studio endpoint above.</p>}
    {presenter.configurations.map(configuration => configuration.kind === 'local' && <section className={'ai-card ai-local-model' + (presenter.snapshot?.activeId === configuration.id ? ' ai-card-active' : '')} key={configuration.id}>
      <h4>{configuration.model}</h4>
      <p>{configuration.runtime} · <span className="ai-endpoint">{configuration.baseUrl}</span></p>
      <p className="ai-muted">{presenter.credentialStatus(configuration)}</p>
      {presenter.snapshot?.activeId === configuration.id && <span className="ai-pill">Active · not a live connection</span>}
      {configuration.requiresToken && !presenter.snapshot?.credentials[configuration.id] && <p>Not ready: re-enter the required session token.</p>}
      <div className="ai-actions">
        <button type="button" className="secondary" disabled={disabled || presenter.snapshot?.activeId === configuration.id}
          onClick={() => { void presenter.connect(configuration.id); }}>Connect</button>
        <button type="button" className="secondary" disabled={disabled} onClick={() => presenter.editLocal(configuration)}>Edit</button>
        <button type="button" className="secondary" disabled={disabled} onClick={() => presenter.requestProbe(configuration)}>Test endpoint</button>
        <button type="button" className="secondary" disabled={disabled} onClick={() => presenter.requestRemoveSecret(configuration.id)}>Remove token</button>
        <button type="button" className="secondary" disabled={disabled} onClick={() => presenter.requestRemoveConfiguration(configuration.id)}>Remove model</button>
      </div>
      {presenter.testMessages[configuration.id] && <p role="status">{presenter.testMessages[configuration.id]}</p>}
    </section>)}
  </div>;
}
