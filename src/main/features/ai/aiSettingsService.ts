import { randomUUID } from 'node:crypto';
import {
  aiRequestTimeoutMilliseconds,
  type AiConfiguration, type AiProbeResult, type AiSnapshot, type SecretChange, type SettingsProbeRequest, type SettingsSaveRequest,
} from '../../../shared/contracts/aiSettings';
import { AiSettingsError } from './aiSettingsError';
import { normalizeLocal, sameCredentialDestination, validateConfigurationSet } from './aiEndpointPolicy';
import {
  configurationRequiresSecret, emptyAiSettings,
  type AiSettingsRepository, type CloudProtection, type StoredAiSettings,
} from './aiSettingsStorage';
import type { AiConnectionClient } from './aiProviderClient';

export class AiSettingsService {
  private state: StoredAiSettings | undefined;
  private tokens = new Map<string, string>();
  private testedAt = new Map<string, string>();
  private writing = false;
  private reads = 0;
  private operation: { id: string; controller: AbortController } | null = null;

  constructor(
    private readonly repository: AiSettingsRepository,
    private readonly protection: CloudProtection,
    private readonly client: AiConnectionClient,
    private readonly demoMode = false,
  ) {}

  private async load(isCurrent: () => boolean = () => true): Promise<StoredAiSettings> {
    if (this.demoMode) return this.state ??= emptyAiSettings();
    const loaded = await this.repository.load();
    if (!isCurrent()) throw new AiSettingsError('CANCELED', 'The settings request expired.');
    if (this.state && loaded.revision !== this.state.revision) {
      this.tokens.clear();
      this.testedAt.clear();
    }
    this.state = loaded;
    return loaded;
  }

  private async snapshot(state: StoredAiSettings): Promise<AiSnapshot> {
    const credentials: Record<string, boolean> = {};
    for (const configuration of state.configurations) {
      credentials[configuration.id] = configuration.kind === 'cloud'
        ? Boolean(state.secretReferences[configuration.id]) : this.tokens.has(configuration.id);
    }
    return {
      revision: state.revision,
      configurations: structuredClone(state.configurations),
      activeId: state.activeId,
      credentials,
      testedAt: Object.fromEntries(this.testedAt),
      protectionAvailable: !this.demoMode && await this.protection.available(),
      demoMode: this.demoMode,
    };
  }

  async read(): Promise<AiSnapshot> {
    if (this.writing || this.operation) throw new AiSettingsError('BUSY', 'Finish the current settings operation before reloading.');
    this.reads += 1;
    try {
      return await this.snapshot(await this.load());
    } finally {
      this.reads -= 1;
    }
  }

  private assertWritable(): void {
    if (this.demoMode) throw new AiSettingsError('DENIED', 'AI configuration and network requests are disabled in Demo mode.');
    if (this.writing || this.reads > 0 || this.operation) throw new AiSettingsError('BUSY', 'Finish or cancel the current settings operation first.');
  }

  private async requireReady(state: StoredAiSettings, id: string | null, tokens = this.tokens): Promise<void> {
    if (!id) return;
    const configuration = state.configurations.find(item => item.id === id);
    if (!configuration?.model) throw new AiSettingsError('VALIDATION', 'Choose a model before activating it.');
    const hasCredential = configuration.kind === 'cloud'
      ? Boolean(state.secretReferences[id]) : tokens.has(id);
    if (configurationRequiresSecret(configuration) && !hasCredential) {
      throw new AiSettingsError('CREDENTIAL', 'Enter the required key or session token before activating this model.');
    }
    if (configuration.kind === 'cloud' && !await this.protection.available()) {
      throw new AiSettingsError('PROTECTION', 'Protected cloud-key access is unavailable. No model was activated.');
    }
  }

  async save(request: SettingsSaveRequest): Promise<AiSnapshot> {
    this.assertWritable();
    this.writing = true;
    try {
      const current = await this.load();
      if (request.expectedRevision !== current.revision) throw new AiSettingsError('CONFLICT', 'Settings changed. Reload before saving your draft.');
      validateConfigurationSet(request.configurations, request.activeId);
      const configurations = request.configurations.map(item => item.kind === 'local' ? normalizeLocal(item) : item);
      for (const id of Object.keys(request.secretChanges)) {
        if (!configurations.some(item => item.id === id)) throw new AiSettingsError('VALIDATION', 'A credential change has no matching configuration.');
      }
      const next: StoredAiSettings = {
        version: 1, revision: randomUUID(), configurations, activeId: request.activeId,
        secretReferences: {}, encryptedSecrets: {},
      };
      const nextTokens = new Map<string, string>();
      for (const configuration of configurations) {
        const prior = current.configurations.find(item => item.id === configuration.id);
        const change = request.secretChanges[configuration.id] ?? { action: 'keep' as const };
        const canReuse = prior && sameCredentialDestination(prior, configuration);
        if (configuration.kind === 'cloud') {
          if (change.action === 'replace') {
            const reference = randomUUID();
            next.encryptedSecrets[reference] = await this.protection.encrypt(change.value);
            next.secretReferences[configuration.id] = reference;
          } else if (change.action === 'keep' && canReuse) {
            const reference = current.secretReferences[configuration.id];
            if (reference) {
              next.secretReferences[configuration.id] = reference;
              next.encryptedSecrets[reference] = current.encryptedSecrets[reference];
            }
          }
        } else if (change.action === 'replace') {
          nextTokens.set(configuration.id, change.value);
        } else if (change.action === 'keep' && canReuse) {
          const token = this.tokens.get(configuration.id);
          if (token) nextTokens.set(configuration.id, token);
        }
        if (change.action === 'remove' && next.activeId === configuration.id
          && configurationRequiresSecret(configuration)) next.activeId = null;
      }
      const priorActive = current.configurations.find(item => item.id === current.activeId);
      const nextActive = next.configurations.find(item => item.id === next.activeId);
      const activeChanged = next.activeId !== current.activeId
        || JSON.stringify(priorActive) !== JSON.stringify(nextActive)
        || (next.activeId !== null && request.secretChanges[next.activeId]?.action === 'replace');
      if (activeChanged) await this.requireReady(next, next.activeId, nextTokens);
      await this.repository.save(next, current.revision);
      this.state = next;
      this.tokens = nextTokens;
      this.testedAt.clear();
      return await this.snapshot(next);
    } finally {
      this.writing = false;
    }
  }

  async activate(expectedRevision: string, configurationId: string | null): Promise<AiSnapshot> {
    this.assertWritable();
    this.writing = true;
    try {
      const current = await this.load();
      if (current.revision !== expectedRevision) throw new AiSettingsError('CONFLICT', 'Settings changed. Reload before connecting.');
      await this.requireReady(current, configurationId);
      const next = { ...current, activeId: configurationId, revision: randomUUID() };
      await this.repository.save(next, current.revision);
      this.state = next;
      return await this.snapshot(next);
    } finally {
      this.writing = false;
    }
  }

  private async credential(configuration: AiConfiguration, change: SecretChange, state: StoredAiSettings): Promise<string> {
    if (change.action === 'replace') return change.value;
    if (change.action === 'remove') return '';
    const saved = state.configurations.find(item => item.id === configuration.id);
    if (!saved || !sameCredentialDestination(saved, configuration)) {
      if (configuration.kind === 'cloud' || configuration.requiresToken) {
        throw new AiSettingsError('CREDENTIAL', 'Enter a credential for this exact destination.');
      }
      return '';
    }
    if (configuration.kind === 'local') return this.tokens.get(configuration.id) ?? '';
    const reference = state.secretReferences[configuration.id];
    if (!reference) return '';
    return await this.protection.decrypt(state.encryptedSecrets[reference]);
  }

  async probe(request: SettingsProbeRequest, discovery: false): Promise<AiProbeResult>;
  async probe(request: SettingsProbeRequest, discovery: true): Promise<string[]>;
  async probe(request: SettingsProbeRequest, discovery: boolean): Promise<AiProbeResult | string[]> {
    this.assertWritable();
    if (!discovery && !request.configuration.model) throw new AiSettingsError('VALIDATION', 'Choose a model identifier first.');
    if (discovery && request.configuration.kind !== 'local') throw new AiSettingsError('DENIED', 'Discovery is only available for local models.');
    const configuration = request.configuration.kind === 'local' ? normalizeLocal(request.configuration) : request.configuration;
    const controller = new AbortController();
    const operation = { id: request.operationId, controller };
    this.operation = operation;
    if (!discovery) this.testedAt.delete(configuration.id);
    let timedOut = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let onCancel = (): void => undefined;
    const isCurrent = (): boolean => this.operation === operation && !controller.signal.aborted;
    const assertCurrent = (): void => {
      if (!isCurrent()) throw new AiSettingsError('CANCELED', 'The request was canceled or superseded.');
    };
    const work = async (): Promise<AiProbeResult | string[]> => {
      const state = await this.load(isCurrent);
      assertCurrent();
      const credential = await this.credential(configuration, request.secret, state);
      assertCurrent();
      if (configurationRequiresSecret(configuration) && !credential) throw new AiSettingsError('CREDENTIAL', 'Enter a cloud key or the required local token first.');
      let models: string[] | undefined;
      if (discovery) models = await this.client.discover(configuration, credential, controller.signal);
      else await this.client.test(configuration, credential, controller.signal);
      assertCurrent();
      const latest = await this.repository.load();
      assertCurrent();
      if (latest.revision !== state.revision) throw new AiSettingsError('CONFLICT', 'Settings changed while the request was running. The result was discarded.');
      if (models) return models;
      const testedAt = new Date().toISOString();
      const saved = state.configurations.find(item => item.id === configuration.id);
      const draft = request.secret.action !== 'keep' || JSON.stringify(saved) !== JSON.stringify(configuration);
      if (!draft) this.testedAt.set(configuration.id, testedAt);
      return { configurationId: configuration.id, testedAt, draft };
    };
    try {
      return await Promise.race([
        work(),
        new Promise<never>((_resolve, reject) => {
          onCancel = () => reject(new AiSettingsError('CANCELED', 'The request was canceled.'));
          controller.signal.addEventListener('abort', onCancel, { once: true });
          timeout = setTimeout(() => {
            timedOut = true;
            controller.abort();
            reject(new AiSettingsError('TIMEOUT', 'The request timed out. It was not retried.'));
          }, aiRequestTimeoutMilliseconds);
        }),
      ]);
    } catch (error) {
      if (timedOut) throw new AiSettingsError('TIMEOUT', 'The request timed out. It was not retried.');
      if (controller.signal.aborted) throw new AiSettingsError('CANCELED', 'The request was canceled.');
      if (error instanceof AiSettingsError) throw error;
      const status = error && typeof error === 'object' && 'statusCode' in error ? error.statusCode : undefined;
      if (status === 401 || status === 403) throw new AiSettingsError('CREDENTIAL', 'The credential or model access was rejected.');
      if (status === 429) throw new AiSettingsError('RATE_LIMIT', 'The provider rate limit or quota was reached. No retry was sent.');
      throw new AiSettingsError('UNAVAILABLE', 'The provider request failed. Check the model, credential, and endpoint; no retry was sent.');
    } finally {
      if (timeout) clearTimeout(timeout);
      controller.signal.removeEventListener('abort', onCancel);
      if (this.operation === operation) this.operation = null;
    }
  }

  cancel(operationId: string): null {
    if (this.operation?.id === operationId) this.operation.controller.abort();
    return null;
  }

  async activeModel(): Promise<{ configuration: AiConfiguration; credential: string; revision: string }> {
    if (this.demoMode) {
      throw new AiSettingsError('DENIED', 'AI features are disabled in Demo mode.');
    }
    const state = await this.load();
    if (!state.activeId) {
      throw new AiSettingsError('VALIDATION', 'Select and activate an AI model in Settings before using AI features.');
    }
    const configuration = state.configurations.find((item) => item.id === state.activeId);
    if (!configuration?.model) {
      throw new AiSettingsError('VALIDATION', 'Choose an active AI model in Settings before using AI features.');
    }
    let credential = '';
    if (configuration.kind === 'cloud') {
      const encrypted = state.encryptedSecrets[configuration.id];
      if (!encrypted) {
        throw new AiSettingsError('CREDENTIAL', 'Enter and save the required API key in Settings.');
      }
      credential = await this.protection.decrypt(encrypted);
    } else {
      credential = this.tokens.get(configuration.id) ?? '';
      if (configurationRequiresSecret(configuration) && !credential) {
        throw new AiSettingsError('CREDENTIAL', 'Enter the local session token in Settings before using this model.');
      }
    }
    return { configuration, credential, revision: state.revision };
  }

  dispose(): void {
    this.operation?.controller.abort();
    this.tokens.clear();
    this.testedAt.clear();
  }
}
