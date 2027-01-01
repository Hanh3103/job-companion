import {
  aiRequestTimeoutMilliseconds,
  type AiConfiguration,
} from '../../../shared/contracts/aiSettings';
import { AiSettingsError } from './aiSettingsError';

export function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1] : trimmed;
  return JSON.parse(candidate);
}

export function providerOptionsFor(configuration: AiConfiguration) {
  // Ollama's OpenAI-compatible endpoint maps reasoning_effort "none" to think=false.
  return configuration.kind === 'local' && configuration.runtime === 'Ollama'
    ? { openaiCompatible: { reasoningEffort: 'none' as const } }
    : undefined;
}

export function timeoutSeconds(): number {
  return Math.round(aiRequestTimeoutMilliseconds / 1000);
}

export function mapGenerationError(
  error: unknown,
  options: {
    timedOut: boolean;
    aborted: boolean;
    action: string;
    failureMessage: string;
  },
): AiSettingsError {
  if (options.timedOut) {
    return new AiSettingsError(
      'TIMEOUT',
      `${options.action} timed out after ${timeoutSeconds()} seconds. No retry was sent.`,
    );
  }
  if (options.aborted) {
    return new AiSettingsError('CANCELED', `${options.action} was canceled.`);
  }
  if (error instanceof AiSettingsError) return error;
  if (error instanceof SyntaxError) {
    return new AiSettingsError('RESPONSE', 'The AI response could not be parsed as JSON.');
  }
  const status = error && typeof error === 'object' && 'statusCode' in error
    ? error.statusCode
    : undefined;
  if (status === 401 || status === 403) {
    return new AiSettingsError('CREDENTIAL', 'The model credential was rejected. Check Settings.');
  }
  if (status === 429) {
    return new AiSettingsError('RATE_LIMIT', 'Provider rate limit reached. No retry was sent.');
  }
  return new AiSettingsError('UNAVAILABLE', options.failureMessage);
}
