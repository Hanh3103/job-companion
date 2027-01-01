import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { createOpenCode } from '@opencode/ai-sdk-provider';
import { connectionTestPrompt, type AiConfiguration } from '../../../shared/contracts/aiSettings';
import { AiSettingsError } from './aiSettingsError';
import { cloudBaseUrls, localEndpoint } from './aiEndpointPolicy';
import { protectedProviderFetch } from './aiHttpTransport';

export interface AiConnectionClient {
  test(configuration: AiConfiguration, credential: string, signal: AbortSignal): Promise<void>;
  discover(configuration: AiConfiguration, credential: string, signal: AbortSignal): Promise<string[]>;
}

export function languageModel(configuration: AiConfiguration, credential: string) {
  const fetch = protectedProviderFetch(configuration);
  if (configuration.kind === 'local') {
    return createOpenAICompatible({
      name: 'local', baseURL: localEndpoint(configuration.baseUrl).href,
      apiKey: credential || undefined, fetch,
    }).chatModel(configuration.model);
  }
  switch (configuration.provider) {
    case 'google':
      return createGoogleGenerativeAI({ apiKey: credential, baseURL: cloudBaseUrls.google, fetch })(configuration.model);
    case 'openai':
      return createOpenAI({ apiKey: credential, baseURL: cloudBaseUrls.openai, fetch }).responses(configuration.model);
    case 'anthropic':
      return createAnthropic({ apiKey: credential, baseURL: cloudBaseUrls.anthropic, fetch })(configuration.model);
    case 'opencode':
      return createOpenCode({ apiKey: credential, baseURL: cloudBaseUrls.opencode, fetch })(configuration.model);
  }
}

export const aiConnectionClient: AiConnectionClient = {
  async test(configuration, credential, signal) {
    // Ollama's OpenAI-compatible endpoint maps reasoning_effort "none" to think=false.
    const providerOptions = configuration.kind === 'local' && configuration.runtime === 'Ollama'
      ? { openaiCompatible: { reasoningEffort: 'none' } }
      : undefined;
    const result = await generateText({
      model: languageModel(configuration, credential),
      prompt: connectionTestPrompt,
      maxOutputTokens: 64,
      maxRetries: 0,
      abortSignal: signal,
      providerOptions,
    });
    if (!result.text.trim() || result.text.length > 4096) {
      throw new AiSettingsError('RESPONSE', 'The model did not return a valid bounded text response.');
    }
  },
  async discover(configuration, credential, signal) {
    if (configuration.kind !== 'local') throw new AiSettingsError('DENIED', 'Model discovery is only available for local endpoints.');
    const headers: Record<string, string> = {};
    if (credential) headers.authorization = `Bearer ${credential}`;
    const response = await protectedProviderFetch(configuration)(`${localEndpoint(configuration.baseUrl).href.replace(/\/$/, '')}/models`, {
      method: 'GET', headers, signal,
    });
    if (!response.ok) throw new AiSettingsError(response.status === 401 || response.status === 403 ? 'CREDENTIAL' : 'UNAVAILABLE', 'Local model discovery failed. Check the runtime and token.');
    const value: unknown = await response.json();
    if (!value || typeof value !== 'object' || !('data' in value) || !Array.isArray(value.data) || value.data.length > 100) {
      throw new AiSettingsError('RESPONSE', 'The runtime did not return a supported bounded model list.');
    }
    const models = value.data.map((item: unknown) => {
      if (!item || typeof item !== 'object' || !('id' in item) || typeof item.id !== 'string'
        || item.id.length > 128 || !/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(item.id)) {
        throw new AiSettingsError('RESPONSE', 'The runtime returned an invalid model identifier.');
      }
      return item.id;
    });
    return [...new Set(models)];
  },
};
