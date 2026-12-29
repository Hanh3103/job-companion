import { useCallback, useEffect, useRef, useState } from 'react';
import {
  aiConfiguration, configurationLabel, modelIdentifier, settingsProbeRequest, settingsSaveRequest,
  type AiConfiguration, type AiSettingsApi, type AiSnapshot, type LocalConfiguration,
  type SecretChange, type SettingsProbeRequest,
} from '../../../../shared/contracts/aiSettings';
import { aiSettingsClient } from '../aiSettingsClient';

type Confirmation =
  | { kind: 'reload'; saved: AiSnapshot }
  | { kind: 'probe'; discovery: boolean; request: SettingsProbeRequest }
  | { kind: 'remove-secret'; id: string }
  | { kind: 'remove-configuration'; id: string };

function localDraft(): LocalConfiguration {
  return {
    id: crypto.randomUUID(), kind: 'local', runtime: 'Ollama', model: '',
    baseUrl: 'http://localhost:11434/v1', requiresToken: false,
  };
}

export function useAiSettingsPresenter(client: AiSettingsApi = aiSettingsClient) {
  const [snapshot, setSnapshot] = useState<AiSnapshot | null>(null);
  const [configurations, setConfigurations] = useState<AiConfiguration[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [secretChanges, setSecretChanges] = useState<Record<string, SecretChange>>({});
  const [local, setLocal] = useState<LocalConfiguration>(localDraft);
  const [isLocalDirty, setIsLocalDirty] = useState(false);
  const [editingLocalId, setEditingLocalId] = useState<string | null>(null);
  const [localToken, setLocalToken] = useState('');
  const [models, setModels] = useState<string[]>([]);
  const [modelDrafts, setModelDrafts] = useState<Record<string, string>>({});
  const [testMessages, setTestMessages] = useState<Record<string, string>>({});
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [needsReload, setNeedsReload] = useState(false);
  const busy = useRef(false);
  const operationId = useRef<string | null>(null);
  const generation = useRef(0);
  const mounted = useRef(true);

  function adopt(value: AiSnapshot): void {
    setSnapshot(value);
    setNeedsReload(false);
    setConfigurations(value.configurations);
    setActiveId(value.activeId);
    setSecretChanges({});
    setModelDrafts({});
    setTestMessages(Object.fromEntries(Object.entries(value.testedAt).map(([id, time]) => [id, `Test passed at ${time}`])));
    setLocal(localDraft());
    setLocalToken('');
    setIsLocalDirty(false);
    setEditingLocalId(null);
    setModels([]);
  }

  const load = useCallback(async (): Promise<void> => {
    if (busy.current) return;
    busy.current = true;
    setIsLoading(true);
    try {
      const result = await client.read();
      if (!mounted.current) return;
      if (!result.ok) { setError(result.message); return; }
      adopt(result.data);
      setError('');
    } catch {
      if (mounted.current) setError('AI settings could not be loaded. Retry without changing the saved file.');
    } finally {
      busy.current = false;
      if (mounted.current) setIsLoading(false);
    }
  }, [client]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      generation.current += 1;
      if (operationId.current) void client.cancel({ operationId: operationId.current }).catch(() => undefined);
    };
  }, [client, load]);

  const hasDraftChanges = Boolean(snapshot) && (
    JSON.stringify(configurations) !== JSON.stringify(snapshot?.configurations)
    || activeId !== snapshot?.activeId || Object.keys(secretChanges).length > 0
  );
  const isDirty = hasDraftChanges || isLocalDirty || editingLocalId !== null || localToken.length > 0 || Object.keys(modelDrafts).length > 0;

  function edited(): void {
    generation.current += 1;
    setTestMessages({});
    setError('');
    setNotice('');
  }

  function changeConfiguration(value: AiConfiguration): void {
    if (busy.current) return;
    edited();
    setConfigurations(previous => previous.map(item => item.id === value.id ? value : item));
  }

  function changeSecret(id: string, value: string): void {
    if (busy.current) return;
    edited();
    setSecretChanges(previous => ({ ...previous, [id]: { action: 'replace', value } }));
  }

  function cancelReplacement(id: string): void {
    if (busy.current) return;
    edited();
    setSecretChanges(previous => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
  }

  function changeLocal(value: LocalConfiguration): void {
    if (busy.current) return;
    edited();
    if (value.baseUrl !== local.baseUrl || value.runtime !== local.runtime) setModels([]);
    setLocal(value);
    setIsLocalDirty(true);
  }

  function cancelLocal(): void {
    if (busy.current) return;
    setLocal(localDraft());
    setLocalToken('');
    setIsLocalDirty(false);
    setEditingLocalId(null);
    setModels([]);
  }

  function stageLocal(): void {
    if (busy.current) return;
    const parsed = aiConfiguration.safeParse(local);
    if (!parsed.success || parsed.data.kind !== 'local') {
      setError('Enter a runtime, bounded model identifier, and endpoint before staging the local model.');
      return;
    }
    if (configurations.length >= 24 && !editingLocalId) { setError('Keep at most 20 local configurations.'); return; }
    edited();
    const value = parsed.data;
    setConfigurations(previous => [...previous.filter(item => item.id !== value.id), value]);
    if (localToken) setSecretChanges(previous => ({ ...previous, [value.id]: { action: 'replace', value: localToken } }));
    setLocal(localDraft());
    setLocalToken('');
    setIsLocalDirty(false);
    setEditingLocalId(null);
    setModels([]);
    setNotice('Local configuration staged. Use Save settings to commit it; any token is session-only.');
  }

  async function reconcile(): Promise<void> {
    if (busy.current) return;
    busy.current = true;
    setIsBusy(true);
    try {
      const result = await client.read();
      if (!mounted.current) return;
      if (!result.ok) { setError(result.message); return; }
      setConfirmation({ kind: 'reload', saved: result.data });
    } catch {
      if (mounted.current) setError('Saved settings could not be read. Your draft is unchanged.');
    } finally {
      busy.current = false;
      if (mounted.current) setIsBusy(false);
    }
  }

  async function save(): Promise<void> {
    if (!snapshot || busy.current) return;
    if (needsReload) { setError('Reload and reconcile saved settings before retrying. Your draft is retained.'); return; }
    if (isLocalDirty || editingLocalId || localToken || Object.keys(modelDrafts).length > 0) { setError('Stage or cancel open local/custom-model editors before saving settings.'); return; }
    const parsed = settingsSaveRequest.safeParse({ expectedRevision: snapshot.revision, configurations, activeId, secretChanges });
    if (!parsed.success) { setError('Review model identifiers and newly entered credentials. Your draft is retained.'); return; }
    busy.current = true;
    setIsBusy(true);
    setError('');
    try {
      const result = await client.save(parsed.data);
      if (!mounted.current) return;
      if (!result.ok) { setError(result.message); if (result.code === 'CONFLICT' || result.code === 'STORAGE') setNeedsReload(true); return; }
      adopt(result.data);
      setNotice('Settings saved. Saved cloud keys use OS-backed encryption; local tokens are available for this app session only.');
    } catch {
      if (mounted.current) { setNeedsReload(true); setError('The save outcome could not be confirmed. Keep your draft and reload before retrying.'); }
    } finally {
      busy.current = false;
      if (mounted.current) setIsBusy(false);
    }
  }

  async function connect(id: string): Promise<void> {
    if (!snapshot || busy.current) return;
    if (needsReload) { setError('Reload saved settings before connecting.'); return; }
    if (isDirty) { setError('Save or discard settings edits before using Connect. Connect never saves other edits or runs a test.'); return; }
    busy.current = true;
    setIsBusy(true);
    try {
      const result = await client.activate({ expectedRevision: snapshot.revision, configurationId: id });
      if (!mounted.current) return;
      if (!result.ok) { setError(result.message); return; }
      adopt(result.data);
      setNotice('Active model changed. This did not test or contact the provider.');
    } catch {
      if (mounted.current) setError('Activation could not be confirmed. Reload saved settings.');
    } finally {
      busy.current = false;
      if (mounted.current) setIsBusy(false);
    }
  }

  function requestProbe(configuration: AiConfiguration, discovery = false, localEditor = false): void {
    if (busy.current || snapshot?.demoMode) return;
    const secret: SecretChange = localEditor && localToken
      ? { action: 'replace', value: localToken } : secretChanges[configuration.id] ?? { action: 'keep' };
    const parsed = settingsProbeRequest.safeParse({ operationId: crypto.randomUUID(), configuration, secret, consent: true });
    if (!parsed.success || (!discovery && !configuration.model)) { setError('Review the model, endpoint, and credential before testing.'); return; }
    setConfirmation({ kind: 'probe', discovery, request: parsed.data });
  }

  async function confirm(): Promise<void> {
    if (!confirmation || busy.current) return;
    const selected = confirmation;
    setConfirmation(null);
    if (selected.kind === 'reload') {
      adopt(selected.saved);
      setError('');
      setNotice('Loaded the committed settings. Pending edits and newly entered credentials were discarded by your confirmation.');
      return;
    }
    if (selected.kind !== 'probe') {
      edited();
      if (selected.kind === 'remove-configuration') {
        setConfigurations(previous => previous.filter(item => item.id !== selected.id));
        setSecretChanges(previous => { const next = { ...previous }; delete next[selected.id]; return next; });
        if (activeId === selected.id) setActiveId(null);
      } else {
        setSecretChanges(previous => ({ ...previous, [selected.id]: { action: 'remove' } }));
        const configuration = configurations.find(item => item.id === selected.id);
        if (activeId === selected.id && (configuration?.kind === 'cloud' || (configuration?.kind === 'local' && configuration.requiresToken))) setActiveId(null);
      }
      setNotice('Removal staged, not yet committed. Use Save settings to apply it.');
      return;
    }
    busy.current = true;
    operationId.current = selected.request.operationId;
    const startedGeneration = generation.current;
    setIsBusy(true);
    setError('');
    setNotice('');
    setTestMessages(previous => { const next = { ...previous }; delete next[selected.request.configuration.id]; return next; });
    try {
      if (selected.discovery) {
        const result = await client.discover(selected.request);
        if (!mounted.current || generation.current !== startedGeneration) return;
        if (!result.ok) { setError(result.message); return; }
        setModels(result.data);
        setNotice(`Fetched ${result.data.length} model identifiers. Discovery did not verify inference or activate a model.`);
      } else {
        const result = await client.test(selected.request);
        if (!mounted.current || generation.current !== startedGeneration) return;
        if (!result.ok) { setError(result.message); return; }
        setTestMessages(previous => ({ ...previous, [result.data.configurationId]: `Test passed${result.data.draft ? ' for unsaved configuration' : ''} at ${result.data.testedAt}` }));
      }
    } catch {
      if (mounted.current) setError('The request did not complete. Your settings draft is retained.');
    } finally {
      operationId.current = null;
      busy.current = false;
      if (mounted.current) setIsBusy(false);
    }
  }

  async function cancelOperation(): Promise<void> {
    const id = operationId.current;
    if (!id) return;
    generation.current += 1;
    try {
      const result = await client.cancel({ operationId: id });
      if (!result.ok) setError(result.message);
      else setNotice('Cancellation requested. No retry will be sent.');
    } catch {
      setError('Cancellation could not be confirmed. Wait for the request timeout before retrying.');
    }
  }

  function editLocal(configuration: LocalConfiguration): void {
    if (busy.current) return;
    if (isLocalDirty || localToken || editingLocalId) { setError('Stage or cancel the current local editor first.'); return; }
    setLocal(configuration);
    setEditingLocalId(configuration.id);
    setLocalToken('');
    setModels([]);
  }

  function credentialStatus(configuration: AiConfiguration): string {
    const change = secretChanges[configuration.id];
    if (change?.action === 'remove') return 'Removal pending Save';
    if (change?.action === 'replace') return 'Unsaved credential';
    if (configuration.kind === 'local') return snapshot?.credentials[configuration.id] ? 'Token available for this session' : 'No session token; re-enter if required';
    return snapshot?.credentials[configuration.id] ? 'Key saved · Encrypted on this device' : 'Not configured';
  }

  return {
    snapshot, configurations, activeId, secretChanges, local, localToken, models, modelDrafts, editingLocalId,
    isDirty, isBusy, isLoading, error, notice, confirmation, testMessages,
    load, reconcile, needsReload, save, connect, changeConfiguration, changeSecret, cancelReplacement, changeLocal,
    cancelLocal, stageLocal, requestProbe, confirm, cancelOperation, editLocal, credentialStatus,
    chooseActive(id: string | null) { if (!busy.current) { edited(); setActiveId(id); } },
    changeLocalToken(value: string) { if (!busy.current) { edited(); setLocalToken(value); setIsLocalDirty(true); } },
    requestRemoveSecret(id: string) { setConfirmation({ kind: 'remove-secret', id }); },
    requestRemoveConfiguration(id: string) { setConfirmation({ kind: 'remove-configuration', id }); },
    cancelConfirmation() { setConfirmation(null); },
    dismissNotice() { setNotice(''); },
    startCustomModel(id: string) { if (!busy.current) setModelDrafts(previous => ({ ...previous, [id]: '' })); },
    changeCustomModel(id: string, value: string) { if (!busy.current) { edited(); setModelDrafts(previous => ({ ...previous, [id]: value })); } },
    cancelCustomModel(id: string) { if (!busy.current) setModelDrafts(previous => { const next = { ...previous }; delete next[id]; return next; }); },
    commitCustomModel(id: string) {
      if (busy.current) return;
      const parsed = modelIdentifier.safeParse(modelDrafts[id]);
      const configuration = configurations.find(item => item.id === id);
      if (!parsed.success || !configuration) { setError('Enter a valid model identifier of at most 128 characters.'); return; }
      changeConfiguration({ ...configuration, model: parsed.data });
      setModelDrafts(previous => { const next = { ...previous }; delete next[id]; return next; });
    },
    label: configurationLabel,
  };
}
export type AiSettingsPresenter = ReturnType<typeof useAiSettingsPresenter>;
