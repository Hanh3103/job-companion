import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { aiConfiguration, cloudProviders, type AiConfiguration } from '../../../shared/contracts/aiSettings';
import { AiSettingsError } from './aiSettingsError';
import { validateConfigurationSet } from './aiEndpointPolicy';

const storedSettings = z.object({
  version: z.literal(1),
  revision: z.string().uuid(),
  configurations: z.array(aiConfiguration).min(4).max(24),
  activeId: z.string().uuid().nullable(),
  secretReferences: z.record(z.string().uuid(), z.string().uuid()),
  encryptedSecrets: z.record(z.string().uuid(), z.string().max(32768).regex(/^[A-Za-z0-9+/]+={0,2}$/)),
}).strict();
export type StoredAiSettings = z.infer<typeof storedSettings>;
export interface CloudProtection {
  available(): Promise<boolean>;
  encrypt(value: string): Promise<string>;
  decrypt(value: string): Promise<string>;
}

export function emptyAiSettings(): StoredAiSettings {
  return {
    version: 1,
    revision: randomUUID(),
    configurations: cloudProviders.map(provider => ({
      id: randomUUID(), kind: 'cloud' as const, provider,
      model: provider === 'google' ? 'gemini-helium' : '',
    })),
    activeId: null,
    secretReferences: {},
    encryptedSecrets: {},
  };
}

export interface AiSettingsRepository {
  load(): Promise<StoredAiSettings>;
  save(settings: StoredAiSettings, expectedRevision: string): Promise<void>;
}

export class FileAiSettingsRepository implements AiSettingsRepository {
  private initial = emptyAiSettings();
  constructor(private readonly directory: string) {}

  private async readFile(): Promise<StoredAiSettings | null> {
    const filename = path.join(this.directory, 'settings.json');
    let info;
    try {
      info = await fs.lstat(filename);
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') return null;
      throw error;
    }
    if (!info.isFile() || info.isSymbolicLink() || info.size > 1048576) {
      throw new AiSettingsError('STORAGE', 'The AI settings file is not valid. Restore it before saving.');
    }
    const settings = storedSettings.parse(JSON.parse(await fs.readFile(filename, 'utf8')));
    validateConfigurationSet(settings.configurations, settings.activeId);
    for (const [id, reference] of Object.entries(settings.secretReferences)) {
      if (!settings.configurations.some(item => item.id === id && item.kind === 'cloud')
        || !settings.encryptedSecrets[reference]) throw new AiSettingsError('STORAGE', 'The saved cloud-key references are incomplete.');
    }
    return settings;
  }

  async load(): Promise<StoredAiSettings> {
    return await this.readFile() ?? structuredClone(this.initial);
  }

  async save(settings: StoredAiSettings, expectedRevision: string): Promise<void> {
    const current = await this.load();
    if (current.revision !== expectedRevision) throw new AiSettingsError('CONFLICT', 'Settings changed. Reload before saving; retain your edits first.');
    storedSettings.parse(settings);
    await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
    const directoryInfo = await fs.lstat(this.directory);
    if (!directoryInfo.isDirectory() || directoryInfo.isSymbolicLink()) throw new AiSettingsError('STORAGE', 'The AI settings directory is not available.');
    const temporary = path.join(this.directory, `settings-${randomUUID()}.tmp`);
    const destination = path.join(this.directory, 'settings.json');
    let committed = false;
    try {
      const file = await fs.open(temporary, 'wx', 0o600);
      try {
        await file.writeFile(JSON.stringify(settings, null, 2) + '\n', 'utf8');
        await file.sync();
      } finally {
        await file.close();
      }
      await fs.rename(temporary, destination);
      committed = true;
      const reread = await this.readFile();
      if (reread?.revision !== settings.revision) throw new Error('Save confirmation failed');
      this.initial = settings;
    } catch {
      if (!committed) await fs.rm(temporary, { force: true }).catch(() => undefined);
      throw new AiSettingsError('STORAGE', committed
        ? 'The save outcome is uncertain. Reload settings before making another change.'
        : 'AI settings were not saved. Your prior settings and draft are retained.');
    }
  }
}

export function configurationRequiresSecret(configuration: AiConfiguration): boolean {
  return configuration.kind === 'cloud' || configuration.requiresToken;
}
