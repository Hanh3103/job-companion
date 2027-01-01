import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { promises as fs, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { aiRequestTimeoutMilliseconds, settingsProbeRequest, settingsSaveRequest, type AiConfiguration, type LocalConfiguration } from '../src/shared/contracts/aiSettings';
import { assertRequestUrl, localEndpoint } from '../src/main/features/ai/aiEndpointPolicy';
import { AiSettingsService } from '../src/main/features/ai/aiSettingsService';
import { AiSettingsError } from '../src/main/features/ai/aiSettingsError';
import { FileAiSettingsRepository, emptyAiSettings, type AiSettingsRepository, type CloudProtection, type StoredAiSettings } from '../src/main/features/ai/aiSettingsStorage';
import type { AiConnectionClient } from '../src/main/features/ai/aiProviderClient';

// Fictional test doubles only. This is not encryption and is never production protection.
const protection: CloudProtection = {
  async available() { return true; },
  async encrypt() { return Buffer.from('fictional opaque test ciphertext').toString('base64'); },
  async decrypt() { return 'fictional-cloud-credential'; },
};

class MemoryRepository implements AiSettingsRepository {
  state = emptyAiSettings();
  writes = 0;
  failNextSave = false;
  async load(): Promise<StoredAiSettings> { return structuredClone(this.state); }
  async save(value: StoredAiSettings, expected: string): Promise<void> {
    if (this.state.revision !== expected) throw new AiSettingsError('CONFLICT', 'Fixture revision changed.');
    if (this.failNextSave) { this.failNextSave = false; throw new AiSettingsError('STORAGE', 'Fictional write failure.'); }
    this.state = structuredClone(value);
    this.writes += 1;
  }
}

function fixture(repository = new MemoryRepository()) {
  const calls: { configuration: AiConfiguration; credential: string }[] = [];
  const client: AiConnectionClient = {
    async test(configuration, credential) { calls.push({ configuration, credential }); },
    async discover(configuration, credential) { calls.push({ configuration, credential }); return ['fictional-local-model']; },
  };
  return { repository, client, calls, service: new AiSettingsService(repository, protection, client) };
}

function localConfiguration(): LocalConfiguration {
  return { id: randomUUID(), kind: 'local', runtime: 'Ollama', model: 'fictional-local-model', baseUrl: 'http://localhost:11434/v1', requiresToken: true };
}

function hasCode(code: string): (error: unknown) => boolean {
  return error => error instanceof AiSettingsError && error.code === code;
}

test('AI IPC schemas reject unknown fields, header injection, and absent consent', () => {
  const state = emptyAiSettings();
  const request = { expectedRevision: state.revision, configurations: state.configurations, activeId: null, secretChanges: {} };
  assert.equal(settingsSaveRequest.safeParse({ ...request, arbitraryHeaders: {} }).success, false);
  assert.equal(settingsSaveRequest.safeParse({ ...request, secretChanges: { [state.configurations[0].id]: { action: 'replace', value: 'fictional\r\nheader' } } }).success, false);
  const local = { ...localConfiguration(), model: '' };
  assert.equal(settingsProbeRequest.safeParse({ operationId: randomUUID(), configuration: local, secret: { action: 'keep' }, consent: true }).success, true);
  assert.equal(settingsProbeRequest.safeParse({ operationId: randomUUID(), configuration: local, secret: { action: 'keep' }, consent: false }).success, false);
  assert.equal(settingsSaveRequest.safeParse({ ...request, configurations: [...state.configurations, local] }).success, false);
});

test('local endpoints allow only localhost and approved ports and paths', () => {
  assert.equal(localEndpoint('http://localhost:11434/v1/').href, 'http://localhost:11434/v1');
  for (const endpoint of [
    'http://127.0.0.1:11434/v1', 'http://[::1]:11434/v1', 'http://192.168.1.10:11434/v1',
    'http://localhost.example.com:11434/v1', 'http://localhost.:11434/v1',
    'http://localhost:9999/v1', 'http://localhost:11434/admin',
    'http://user:password@localhost:11434/v1', 'http://localhost:11434/v1?token=fictional',
    'http://localhost:11434/v1#fragment', 'file:///v1',
  ]) assert.throws(() => localEndpoint(endpoint), hasCode('VALIDATION'));
});

test('request paths cannot change provider, origin, or API purpose', () => {
  const cloud: AiConfiguration = { id: randomUUID(), kind: 'cloud', provider: 'openai', model: 'fictional-model' };
  assert.equal(assertRequestUrl(cloud, 'https://api.openai.com/v1/responses', 'POST').hostname, 'api.openai.com');
  assert.throws(() => assertRequestUrl(cloud, 'https://example.com/v1/responses', 'POST'), hasCode('DENIED'));
  assert.throws(() => assertRequestUrl(cloud, 'https://api.openai.com/v1/files', 'POST'), hasCode('DENIED'));
  const local = localConfiguration();
  assert.throws(() => assertRequestUrl(local, 'http://localhost:11434/v1/models/pull', 'POST'), hasCode('DENIED'));
  assert.throws(() => assertRequestUrl(local, 'http://localhost:1234/v1/models', 'GET'), hasCode('DENIED'));
});

test('reading and saving cloud credentials do not contact a provider or return a key', async () => {
  const f = fixture();
  const initial = await f.service.read();
  const cloud = initial.configurations[0];
  const saved = await f.service.save({ expectedRevision: initial.revision, configurations: initial.configurations, activeId: cloud.id, secretChanges: { [cloud.id]: { action: 'replace', value: 'fictional-cloud-credential' } } });
  assert.equal(saved.credentials[cloud.id], true);
  assert.equal(saved.activeId, cloud.id);
  assert.equal(f.calls.length, 0);
  assert.equal(JSON.stringify(saved).includes('fictional-cloud-credential'), false);
  assert.equal(JSON.stringify(f.repository.state).includes('fictional-cloud-credential'), false);
  assert.equal(Object.keys(f.repository.state.encryptedSecrets).length, 1);
});

test('failed credential replacement preserves the committed settings', async () => {
  const f = fixture();
  const initial = await f.service.read();
  const cloud = initial.configurations[0];
  const saved = await f.service.save({ expectedRevision: initial.revision, configurations: initial.configurations, activeId: cloud.id, secretChanges: { [cloud.id]: { action: 'replace', value: 'fictional-original' } } });
  const before = structuredClone(f.repository.state);
  f.repository.failNextSave = true;
  await assert.rejects(f.service.save({ expectedRevision: saved.revision, configurations: saved.configurations, activeId: saved.activeId, secretChanges: { [cloud.id]: { action: 'replace', value: 'fictional-replacement' } } }), hasCode('STORAGE'));
  assert.deepEqual(f.repository.state, before);
  assert.equal((await f.service.read()).revision, saved.revision);
});

test('local tokens remain in memory and an unchanged active choice survives restart not ready', async () => {
  const f = fixture();
  const initial = await f.service.read();
  const local = localConfiguration();
  const saved = await f.service.save({ expectedRevision: initial.revision, configurations: [...initial.configurations, local], activeId: local.id, secretChanges: { [local.id]: { action: 'replace', value: 'fictional-session-token' } } });
  assert.equal(saved.credentials[local.id], true);
  assert.equal(JSON.stringify(f.repository.state).includes('fictional-session-token'), false);
  assert.deepEqual(f.repository.state.secretReferences, {});
  const restarted = new AiSettingsService(f.repository, protection, f.client);
  const restored = await restarted.read();
  assert.equal(restored.activeId, local.id);
  assert.equal(restored.credentials[local.id], false);
  const configurations = restored.configurations.map(item => item.kind === 'cloud' && item.provider === 'openai' ? { ...item, model: 'fictional-other-model' } : item);
  const updated = await restarted.save({ expectedRevision: restored.revision, configurations, activeId: local.id, secretChanges: {} });
  assert.equal(updated.activeId, local.id);
  await assert.rejects(restarted.activate(updated.revision, local.id), hasCode('CREDENTIAL'));
});

test('required credential removal clears active selection without fallback', async () => {
  const f = fixture();
  const initial = await f.service.read();
  const local = localConfiguration();
  const saved = await f.service.save({ expectedRevision: initial.revision, configurations: [...initial.configurations, local], activeId: local.id, secretChanges: { [local.id]: { action: 'replace', value: 'fictional-session-token' } } });
  const removed = await f.service.save({ expectedRevision: saved.revision, configurations: saved.configurations, activeId: saved.activeId, secretChanges: { [local.id]: { action: 'remove' } } });
  assert.equal(removed.activeId, null);
  assert.equal(removed.credentials[local.id], false);
});

test('draft tests use only the explicit credential and never save it', async () => {
  const f = fixture();
  const initial = await f.service.read();
  const result = await f.service.probe({ operationId: randomUUID(), configuration: initial.configurations[0], secret: { action: 'replace', value: 'fictional-draft-credential' }, consent: true }, false);
  assert.equal(result.draft, true);
  assert.equal(f.repository.writes, 0);
  assert.equal(f.calls[0].credential, 'fictional-draft-credential');
  assert.deepEqual((await f.service.read()).testedAt, {});
});

test('a changed committed revision discards a late test result', async () => {
  const f = fixture();
  const initial = await f.service.read();
  f.client.test = async () => { f.repository.state.revision = randomUUID(); };
  await assert.rejects(f.service.probe({ operationId: randomUUID(), configuration: initial.configurations[0], secret: { action: 'replace', value: 'fictional-draft-credential' }, consent: true }, false), hasCode('CONFLICT'));
  assert.deepEqual((await f.service.read()).testedAt, {});
});

test('cancel settles a stalled request and prevents late dispatch', async () => {
  const f = fixture();
  const initial = await f.service.read();
  let release!: (value: StoredAiSettings) => void;
  f.repository.load = () => new Promise(resolve => { release = resolve; });
  const operationId = randomUUID();
  const pending = f.service.probe({ operationId, configuration: initial.configurations[0], secret: { action: 'replace', value: 'fictional-draft-credential' }, consent: true }, false);
  f.service.cancel(operationId);
  await assert.rejects(pending, hasCode('CANCELED'));
  release(structuredClone(f.repository.state));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(f.calls.length, 0);
});

test('deadline settles a stalled load without dispatching a provider call', async context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const f = fixture();
  const configuration = f.repository.state.configurations[0];
  f.repository.load = () => new Promise(() => undefined);
  const pending = f.service.probe({ operationId: randomUUID(), configuration, secret: { action: 'replace', value: 'fictional-draft-credential' }, consent: true }, false);
  context.mock.timers.tick(aiRequestTimeoutMilliseconds + 1);
  await assert.rejects(pending, hasCode('TIMEOUT'));
  assert.equal(f.calls.length, 0);
  context.mock.timers.reset();
});

test('Demo mode reads no normal settings and forbids network work', async () => {
  const f = fixture();
  f.repository.load = async () => { throw new Error('Demo must not load this repository'); };
  const service = new AiSettingsService(f.repository, protection, f.client, true);
  const snapshot = await service.read();
  assert.equal(snapshot.demoMode, true);
  await assert.rejects(service.probe({ operationId: randomUUID(), configuration: snapshot.configurations[0], secret: { action: 'replace', value: 'fictional-demo-key' }, consent: true }, false), hasCode('DENIED'));
  assert.equal(f.calls.length, 0);
});

test('concurrent renderer reads of the active AI model do not reject each other as busy', async () => {
  const f = fixture();
  const originalLoad = f.repository.load.bind(f.repository);
  let releaseLoads!: () => void;
  const loadsStarted = new Promise<void>((resolve) => { releaseLoads = resolve; });
  let pendingLoads = 0;
  f.repository.load = async () => {
    pendingLoads += 1;
    if (pendingLoads >= 2) releaseLoads();
    await loadsStarted;
    return originalLoad();
  };
  const [first, second] = await Promise.all([f.service.read(), f.service.read()]);
  assert.equal(first.revision, second.revision);
  assert.equal(first.activeId, second.activeId);
});

test('file settings round-trip ciphertext references and refuse corrupt replacement', async () => {
  const directory = await fs.mkdtemp(path.join(tmpdir(), 'job-companion-ai-fixture-'));
  try {
    const repository = new FileAiSettingsRepository(directory);
    const initial = await repository.load();
    const reference = randomUUID();
    const saved = { ...initial, revision: randomUUID(), secretReferences: { [initial.configurations[0].id]: reference }, encryptedSecrets: { [reference]: await protection.encrypt('fictional-cloud-credential') } };
    await repository.save(saved, initial.revision);
    assert.deepEqual(await repository.load(), saved);
    assert.equal((await fs.readFile(path.join(directory, 'settings.json'), 'utf8')).includes('fictional-cloud-credential'), false);
    await fs.writeFile(path.join(directory, 'settings.json'), '{fictional-corrupt-json');
    await assert.rejects(repository.load());
    assert.equal(await fs.readFile(path.join(directory, 'settings.json'), 'utf8'), '{fictional-corrupt-json');
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('the viewport reserves a stable scrollbar gutter between settings tabs', () => {
  const styles = readFileSync('src/renderer/styles.css', 'utf8');
  assert.match(styles, /html\s*\{\s*scrollbar-gutter:\s*stable;\s*\}/);
});
