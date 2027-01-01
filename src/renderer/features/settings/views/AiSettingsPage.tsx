import { useEffect, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent } from 'react';
import { aiRequestTimeoutMilliseconds, cloudApiBaseUrls, configurationLabel, connectionTestPrompt } from '../../../../shared/contracts/aiSettings';
import { Modal } from '../../../components/ui/Modal';
import { Icon } from '../../../components/ui/Icon';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { useAiSettingsPresenter } from '../presenters/useAiSettingsPresenter';
import { CloudProviderCard } from './CloudProviderCard';
import { LocalModelSettings } from './LocalModelSettings';
import './aiSettings.css';

export function AiSettingsPage({ onGuardChange }: { onGuardChange: (guard: ActivityGuard) => void }): JSX.Element {
  const presenter = useAiSettingsPresenter();
  const [tab, setTab] = useState<'ai' | 'general'>('ai');
  const heading = useRef<HTMLHeadingElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const disabled = presenter.isBusy || presenter.isLoading || Boolean(presenter.snapshot?.demoMode);
  const active = presenter.snapshot?.configurations.find(item => item.id === presenter.snapshot?.activeId);
  const activeStatus = !active?.model ? 'Not ready — choose a model'
    : active.kind === 'cloud' && !presenter.snapshot?.protectionAvailable ? 'Not ready — OS key protection unavailable'
    : active.kind === 'cloud' && !presenter.snapshot?.credentials[active.id] ? 'Not ready — add a key'
    : active.kind === 'local' && active.requiresToken && !presenter.snapshot?.credentials[active.id] ? 'Not ready — re-enter token'
    : 'Active, not a live connection';
  useEffect(() => { heading.current?.focus(); }, []);
  useLayoutEffect(() => {
    onGuardChange({ isDirty: presenter.isDirty, isBusy: presenter.isBusy || presenter.isLoading });
  }, [onGuardChange, presenter.isDirty, presenter.isBusy, presenter.isLoading]);
  useEffect(() => () => onGuardChange({ isDirty: false, isBusy: false }), [onGuardChange]);

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - index;
    setTab(next === 0 ? 'ai' : 'general');
    tabs.current[next]?.focus();
  }

  const confirmation = presenter.confirmation;
  return <div className="ai-settings">
    <header className="ai-page-header">
      <div><div className="ai-title"><h1 ref={heading} tabIndex={-1}>Settings</h1></div>
        <p>Optional AI configuration. Application tracking remains available offline.</p></div>
      <button type="button" disabled={disabled || !presenter.snapshot || presenter.needsReload} onClick={() => { void presenter.save(); }}><Icon name="save" size={18} />Save settings</button>
    </header>
    <div role="tablist" aria-label="Settings categories" className="ai-tabs">
      {(['ai', 'general'] as const).map((value, index) => <button key={value} type="button" role="tab"
        id={`settings-tab-${value}`} aria-controls={`settings-panel-${value}`} aria-selected={tab === value}
        tabIndex={tab === value ? 0 : -1} disabled={presenter.isBusy}
        ref={element => { tabs.current[index] = element; }}
        onKeyDown={event => handleTabKey(event, index)} onClick={() => setTab(value)}>
        <Icon name={value === 'ai' ? 'key' : 'settings'} size={18} />{value === 'ai' ? 'AI Models & Keys' : 'General'}
      </button>)}
    </div>
    {presenter.isLoading && <p role="status">Loading local settings…</p>}
    {presenter.error && <div className="alert" role="alert"><p>{presenter.error}</p></div>}
    {!presenter.snapshot && !presenter.isLoading && <button type="button" onClick={() => { void presenter.load(); }}>Retry loading settings</button>}
    {presenter.snapshot && presenter.needsReload && <button type="button" className="secondary" disabled={disabled}
      onClick={() => { void presenter.reconcile(); }}>Reload saved settings</button>}
    {presenter.notice && <div className="notice" role="status"><span>{presenter.notice}</span>
      <button type="button" className="secondary" onClick={presenter.dismissNotice}>Dismiss</button></div>}
    {presenter.isBusy && <div className="notice" role="status"><span>Settings operation in progress. No automatic retry is enabled.</span>
      <button type="button" className="secondary" onClick={() => { void presenter.cancelOperation(); }}>Cancel request</button></div>}
    {presenter.snapshot?.demoMode && <p className="alert">AI setup, keys, and network requests are disabled in Demo mode.</p>}
    {presenter.snapshot && !presenter.snapshot.protectionAvailable && !presenter.snapshot.demoMode && <p className="alert">
      OS-backed async key protection is unavailable. Cloud keys cannot be saved or opened; no plaintext fallback is used.
    </p>}
    <section id="settings-panel-ai" role="tabpanel" aria-labelledby="settings-tab-ai" hidden={tab !== 'ai'}>
      <section className="ai-active-summary" aria-label="Active AI model">
        <div><div className="ai-summary-heading"><h2><Icon name="sparkles" size={20} /> Connected AI Model</h2><span className={'ai-pill' + (!active || activeStatus.startsWith('Not ready') ? ' ai-pill-neutral' : '')} role="status">{active ? activeStatus : 'No active model'}</span></div>
          {active && <p className="ai-muted">{configurationLabel(active)}</p>}
          <p className="ai-muted">One active model across approved AI features. No fallback or automatic test.</p></div>
        <label className="ai-active-select">Active model
          <select value={presenter.activeId ?? ''} disabled={disabled}
            onChange={event => presenter.chooseActive(event.target.value || null)}>
            <option value="">No active model</option>
            {presenter.configurations.map(configuration => <option key={configuration.id} value={configuration.id}>
              {configurationLabel(configuration)}
            </option>)}
          </select>
        </label>
      </section>
      <div className="ai-settings-columns">
        <section className="ai-settings-column" aria-label="Cloud providers">
          <div className="ai-section-heading"><h2><Icon name="key" size={20} /> Cloud AI Providers &amp; API Keys</h2><span className="ai-section-note"><Icon name="shield" size={16} />{presenter.snapshot?.protectionAvailable ? 'OS key protection available' : 'Key protection unavailable'}</span></div>
          <p className="ai-muted">Create a separate key for Job Companion with the least available permissions and a provider-supported spending limit. Revoke it independently when no longer needed. Budgets/alerts are not guaranteed hard caps.</p>
          {presenter.configurations.map(configuration => configuration.kind === 'cloud'
            && <CloudProviderCard key={configuration.id} configuration={configuration} presenter={presenter} />)}
        </section>
        <section className="ai-settings-column" aria-label="Local models">
          <div className="ai-section-heading"><h2><Icon name="server" size={20} />Local Models</h2><span className="ai-pill ai-pill-info">No external API key</span></div>
          <p className="ai-muted">Uses an already-running runtime on localhost. Does not install or download models.</p>
          <LocalModelSettings presenter={presenter} />
        </section>
      </div>
    </section>
    <section id="settings-panel-general" role="tabpanel" aria-labelledby="settings-tab-general" hidden={tab !== 'general'}>
      <div className="ai-general-placeholder"><span className="ai-placeholder-icon"><Icon name="settings" size={24} /></span><h2>General Settings</h2><p>Additional workspace preferences and configuration options will appear here as new features are added.</p></div>
    </section>
    {confirmation && <Modal title={confirmation.kind === 'reload' ? 'Use the saved settings?' : confirmation.kind === 'probe' ? confirmation.discovery ? 'Fetch local model identifiers?' : 'Send a connection test?' : 'Stage removal?'}
      onCancel={presenter.cancelConfirmation}>
      {confirmation.kind === 'reload' ? <>
        <p>The committed settings contain {confirmation.saved.configurations.length} configurations. Your pending edits are still retained.</p>
        <p>Using this saved version will discard all pending edits and newly entered keys or tokens. Cancel to keep your draft. No credential will be resubmitted.</p>
      </> : confirmation.kind === 'probe' ? <>
        <p>Destination: {confirmation.request.configuration.kind === 'local' ? confirmation.request.configuration.baseUrl : cloudApiBaseUrls[confirmation.request.configuration.provider]}</p>
        <p>Model: {confirmation.request.configuration.model || 'Model discovery only'}</p>
        {confirmation.discovery ? <p>Fetches bounded model metadata only. It does not test inference or send saved personal content.</p>
          : <><p>The exact nonpersonal prompt is:</p><pre className="ai-test-prompt">{connectionTestPrompt}</pre><p>Maximum output: 64 tokens. Timeout: {aiRequestTimeoutMilliseconds / 1000} seconds. No automatic retry.</p></>}
        <p>Cloud calls may incur charges and be retained by the provider. Local runtimes may log or forward requests. No resumes, applications, answers, filenames, or attachments are sent.</p>
        {confirmation.request.configuration.kind === 'cloud' && confirmation.request.configuration.provider === 'opencode' && <p>OpenCode-hosted inference may process this request through its upstream provider. Its own key, retention, and billing apply.</p>}
        <p>This does not save draft credentials or change the active model.</p>
      </> : <p>{confirmation.kind === 'remove-secret' ? 'Remove this credential' : 'Remove this local configuration and its session token'} only after Save settings. If required by the active model, the active choice will be cleared without fallback.</p>}
      <div className="dialog-actions">
        <button type="button" className="secondary" onClick={presenter.cancelConfirmation}>Cancel</button>
        <button type="button" onClick={() => { void presenter.confirm(); }}>{confirmation.kind === 'reload' ? 'Use saved settings and discard drafts' : confirmation.kind === 'probe' ? confirmation.discovery ? 'Fetch models' : 'Send test' : 'Stage removal'}</button>
      </div>
    </Modal>}
  </div>;
}
