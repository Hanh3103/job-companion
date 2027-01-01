import { z } from 'zod';

export const cloudProviders = ['google', 'openai', 'anthropic', 'opencode'] as const;
export type CloudProvider = (typeof cloudProviders)[number];
export const connectionTestPrompt = 'Reply with OK. This is a nonpersonal connection test.';
export const aiRequestTimeoutMilliseconds = 60_000;
export const cloudApiBaseUrls: Record<CloudProvider, string> = {
  google: 'https://generativelanguage.googleapis.com/v1beta',
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  opencode: 'https://opencode.ai/inference',
};
export const localRuntimes = ['Ollama', 'LM Studio', 'llama.cpp', 'OpenAI-compatible'] as const;
export const modelIdentifier = z.string().trim().max(128).regex(/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/);
const configurationId = z.string().uuid();
export const aiConfiguration = z.discriminatedUnion('kind', [
  z.object({
    id: configurationId,
    kind: z.literal('cloud'),
    provider: z.enum(cloudProviders),
    model: modelIdentifier.or(z.literal('')),
  }).strict(),
  z.object({
    id: configurationId,
    kind: z.literal('local'),
    runtime: z.enum(localRuntimes),
    model: modelIdentifier,
    baseUrl: z.string().max(512).url(),
    requiresToken: z.boolean(),
  }).strict(),
]);
export type AiConfiguration = z.infer<typeof aiConfiguration>;
export type LocalConfiguration = Extract<AiConfiguration, { kind: 'local' }>;
export const secretChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('keep') }).strict(),
  z.object({ action: z.literal('replace'), value: z.string().min(1).max(4096).regex(/^[^\r\n\u0000]+$/) }).strict(),
  z.object({ action: z.literal('remove') }).strict(),
]);
export type SecretChange = z.infer<typeof secretChange>;
export const settingsSaveRequest = z.object({
  expectedRevision: z.string().uuid(),
  configurations: z.array(aiConfiguration).min(4).max(24),
  activeId: configurationId.nullable(),
  secretChanges: z.record(configurationId, secretChange),
}).strict();
export type SettingsSaveRequest = z.infer<typeof settingsSaveRequest>;
export const settingsActivateRequest = z.object({
  expectedRevision: z.string().uuid(),
  configurationId: configurationId.nullable(),
}).strict();
export const settingsProbeRequest = z.object({
  operationId: z.string().uuid(),
  configuration: z.discriminatedUnion('kind', [
    aiConfiguration.options[0],
    aiConfiguration.options[1].extend({ model: modelIdentifier.or(z.literal('')) }),
  ]),
  secret: secretChange,
  consent: z.literal(true),
}).strict();
export type SettingsProbeRequest = z.infer<typeof settingsProbeRequest>;
export const operationRequest = z.object({ operationId: z.string().uuid() }).strict();
export interface AiSnapshot {
  revision: string;
  configurations: AiConfiguration[];
  activeId: string | null;
  credentials: Record<string, boolean>;
  testedAt: Record<string, string>;
  protectionAvailable: boolean;
  demoMode: boolean;
}
export type AiErrorCode = 'VALIDATION' | 'STORAGE' | 'DENIED' | 'CONFLICT' | 'BUSY'
  | 'PROTECTION' | 'CREDENTIAL' | 'TIMEOUT' | 'CANCELED' | 'RATE_LIMIT' | 'UNAVAILABLE' | 'RESPONSE';
export type AiResult<T> = { ok: true; data: T } | { ok: false; code: AiErrorCode; message: string };
export interface AiProbeResult {
  configurationId: string;
  testedAt: string;
  draft: boolean;
}
export interface AiSettingsApi {
  read(): Promise<AiResult<AiSnapshot>>;
  save(request: SettingsSaveRequest): Promise<AiResult<AiSnapshot>>;
  activate(request: z.infer<typeof settingsActivateRequest>): Promise<AiResult<AiSnapshot>>;
  test(request: SettingsProbeRequest): Promise<AiResult<AiProbeResult>>;
  discover(request: SettingsProbeRequest): Promise<AiResult<string[]>>;
  cancel(request: z.infer<typeof operationRequest>): Promise<AiResult<null>>;
}
export const providerNames: Record<CloudProvider, string> = {
  google: 'Google Gemini', openai: 'OpenAI', anthropic: 'Anthropic', opencode: 'OpenCode',
};
export function configurationLabel(configuration: AiConfiguration): string {
  const provider = configuration.kind === 'cloud' ? providerNames[configuration.provider] : configuration.runtime;
  return `${provider} — ${configuration.model || 'Choose a model'}`;
}
