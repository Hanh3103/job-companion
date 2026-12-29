import { cloudApiBaseUrls, type AiConfiguration, type CloudProvider, type LocalConfiguration } from '../../../shared/contracts/aiSettings';
import { AiSettingsError } from './aiSettingsError';

export const cloudBaseUrls = cloudApiBaseUrls;
const localPorts = new Set(['11434', '1234', '8080', '8000']);

export function localEndpoint(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new AiSettingsError('VALIDATION', 'Enter a valid localhost endpoint.');
  }
  if (url.hostname !== 'localhost' || !['http:', 'https:'].includes(url.protocol)
    || !localPorts.has(url.port) || !['/v1', '/v1/'].includes(url.pathname)
    || url.username || url.password || url.search || url.hash) {
    throw new AiSettingsError('VALIDATION', 'Use localhost, an approved port (11434, 1234, 8080, or 8000), and /v1 without credentials or query parameters.');
  }
  url.pathname = '/v1';
  return url;
}

export function validateConfigurationSet(configurations: AiConfiguration[], activeId: string | null): void {
  const ids = new Set<string>();
  const providers = new Set<string>();
  for (const configuration of configurations) {
    if (ids.has(configuration.id)) throw new AiSettingsError('VALIDATION', 'Configuration identifiers must be unique.');
    ids.add(configuration.id);
    if (configuration.kind === 'local') {
      localEndpoint(configuration.baseUrl);
    } else {
      if (providers.has(configuration.provider)) throw new AiSettingsError('VALIDATION', 'Keep one card for each cloud provider.');
      providers.add(configuration.provider);
    }
  }
  if (providers.size !== 4) throw new AiSettingsError('VALIDATION', 'Keep all four cloud provider cards.');
  if (activeId && !ids.has(activeId)) throw new AiSettingsError('VALIDATION', 'Choose an existing configuration.');
}

export function assertRequestUrl(configuration: AiConfiguration, value: string, method: string): URL {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash) {
    throw new AiSettingsError('DENIED', 'The request destination is not allowed.');
  }
  if (configuration.kind === 'local') {
    const base = localEndpoint(configuration.baseUrl);
    if (url.origin !== base.origin || !(
      (method === 'GET' && url.pathname === '/v1/models')
      || (method === 'POST' && url.pathname === '/v1/chat/completions')
    )) throw new AiSettingsError('DENIED', 'The local API path is not allowed.');
    return url;
  }
  const base = new URL(cloudBaseUrls[configuration.provider]);
  const permittedPaths: Record<CloudProvider, RegExp> = {
    google: /^\/v1beta\/models\/[A-Za-z0-9._:/-]+:generateContent$/,
    openai: /^\/v1\/responses$/,
    anthropic: /^\/v1\/messages$/,
    opencode: /^\/inference\/(google\/v1beta\/models\/[A-Za-z0-9._:/-]+:generateContent|openai\/v1\/(responses|chat\/completions)|anthropic\/v1\/messages)$/,
  };
  if (url.origin !== base.origin || method !== 'POST' || !permittedPaths[configuration.provider].test(url.pathname)) {
    throw new AiSettingsError('DENIED', 'The provider destination is not allowed.');
  }
  return url;
}

export function sameCredentialDestination(left: AiConfiguration, right: AiConfiguration): boolean {
  if (left.kind === 'cloud' && right.kind === 'cloud') return left.provider === right.provider;
  return left.kind === 'local' && right.kind === 'local'
    && left.runtime === right.runtime && localEndpoint(left.baseUrl).href === localEndpoint(right.baseUrl).href;
}

export function normalizeLocal(configuration: LocalConfiguration): LocalConfiguration {
  return { ...configuration, baseUrl: localEndpoint(configuration.baseUrl).href.replace(/\/$/, '') };
}
