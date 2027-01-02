import {
  aiRequestTimeoutMilliseconds,
  type AiConfiguration,
} from '../../../shared/contracts/aiSettings';
import { AiSettingsError } from './aiSettingsError';

export interface ModelJsonSchema<T> {
  safeParse(value: unknown):
    | { success: true; data: T }
    | { success: false };
}

export type ModelJsonParseResult<T> =
  | { status: 'ok'; data: T }
  | { status: 'invalid-json' }
  | { status: 'invalid-format' };

function topLevelJsonObjects(text: string): string[] {
  const objects: string[] = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (depth > 0) {
      if (inString) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') inString = false;
      } else if (char === '"') {
        inString = true;
      } else if (char === '{') {
        depth += 1;
      } else if (char === '}') {
        depth -= 1;
        if (depth === 0 && start >= 0) {
          objects.push(text.slice(start, index + 1));
          start = -1;
        }
      }
    } else if (char === '{') {
      depth = 1;
      start = index;
      inString = false;
      escaped = false;
    }
  }
  return objects;
}

function jsonResponseCandidates(raw: string): string[] {
  const text = raw.replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  const candidates: string[] = [];
  const add = (value: string) => {
    const trimmed = value.trim();
    if (trimmed && !candidates.includes(trimmed)) candidates.push(trimmed);
  };
  add(text);
  const multilineFence = /```[ \t]*[A-Za-z0-9_-]*[ \t]*\r?\n([\s\S]*?)\r?\n?```/g;
  for (const match of text.matchAll(multilineFence)) add(match[1]);
  const singleLineFence = text.match(/^```[ \t]*[A-Za-z0-9_-]*[ \t]*([\s\S]*?)[ \t]*```$/i);
  if (singleLineFence) add(singleLineFence[1]);
  for (const object of topLevelJsonObjects(text)) add(object);
  return candidates;
}

/** Local models often wrap a valid JSON object in prose or a markdown fence. */
export function parseModelJson<T>(raw: string, schema: ModelJsonSchema<T>): ModelJsonParseResult<T> {
  let parsedAnyJson = false;
  for (const candidate of jsonResponseCandidates(raw)) {
    let value: unknown;
    try {
      value = JSON.parse(candidate);
    } catch {
      continue;
    }
    parsedAnyJson = true;
    const parsed = schema.safeParse(value);
    if (parsed.success) return { status: 'ok', data: parsed.data };
  }
  return parsedAnyJson ? { status: 'invalid-format' } : { status: 'invalid-json' };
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
