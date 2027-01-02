import { fitAssessmentModelOutput } from '../../../shared/contracts/resumeAi';
import type { ModelJsonParseResult } from '../ai/aiGeneration';
import type { z } from 'zod';

type FitOutput = z.infer<typeof fitAssessmentModelOutput>;
type RecordValue = Record<string, unknown>;
function record(value: unknown): value is RecordValue {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function aliases(value: RecordValue, mapping: Record<string, string[]>): RecordValue | null {
  const result = { ...value };
  for (const [canonical, names] of Object.entries(mapping)) {
    const present = [canonical, ...names].filter(name => Object.prototype.hasOwnProperty.call(value, name));
    if (present.length > 1 && present.some(name => JSON.stringify(value[name]) !== JSON.stringify(value[present[0]]))) return null;
    if (present.length) result[canonical] = value[present[0]];
    for (const name of names) delete result[name];
  }
  return result;
}
function normalize(value: unknown): unknown {
  if (!record(value)) return null;
  const wrappers = ['fitAssessment', 'fit_assessment', 'assessment', 'result', 'data'].filter(key => Object.prototype.hasOwnProperty.call(value, key));
  if (wrappers.length) {
    if (wrappers.length !== 1 || Object.keys(value).length !== 1 || !record(value[wrappers[0]])) return null;
    value = value[wrappers[0]];
  }
  if (!record(value)) return null;
  const top = aliases(value, { strengths: ['matchedStrengths', 'matched_strengths'], gaps: ['gapsToAddress', 'gaps_to_address'] });
  if (!top) return null;
  if (typeof top.status === 'string') top.status = top.status.trim().toLowerCase();
  if (top.status === undefined && Array.isArray(top.categories) && Array.isArray(top.strengths) && Array.isArray(top.gaps)) top.status = 'assessed';
  if (top.status !== 'assessed') return top;
  delete top.overallScore;
  delete top.overall_score;
  if (Array.isArray(top.categories)) {
    top.categories = top.categories.map(item => {
      if (!record(item)) return item;
      const category = aliases(item, { label: ['name', 'category'], rationale: ['explanation', 'reason'] });
      if (!category) return null;
      if (typeof category.score === 'string' && /^\d{1,3}$/.test(category.score.trim())) category.score = Number(category.score.trim());
      return category;
    });
  }
  for (const key of ['strengths', 'gaps']) {
    if (Array.isArray(top[key])) top[key] = top[key].map(item => record(item)
      ? aliases(item, { summary: ['description', 'detail'], resumeExcerpt: ['resume_excerpt'], jobExcerpt: ['job_excerpt'] })
      : item);
  }
  return top;
}

/** Extract only outermost JSON containers; never reinterpret an array member as a response. */
function fitJsonCandidates(raw: string): string[] {
  const text = raw.replace(/^\uFEFF/, '').trim();
  // A whole JSON document is authoritative; never rescan its members or string contents.
  try { JSON.parse(text); return [text]; } catch { /* Recover prose/fences below. */ }
  const sources: string[] = [];
  let surrounding = '';
  let offset = 0;
  while (offset < text.length) {
    const open = text.indexOf('```', offset);
    if (open < 0) break;
    let bodyStart = open + 3;
    const prefix = /^(?:json)?[ \t]*(?:\r?\n)?/i.exec(text.slice(bodyStart));
    bodyStart += prefix?.[0].length ?? 0;
    let quoted = false;
    let escaped = false;
    let close = -1;
    for (let i = bodyStart; i < text.length; i += 1) {
      const char = text[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') quoted = false;
      } else if (char === '"') quoted = true;
      else if (text.startsWith('```', i)) { close = i; break; }
    }
    if (close < 0) break;
    surrounding += text.slice(offset, open) + '\n';
    sources.push(text.slice(bodyStart, close).trim());
    offset = close + 3;
  }
  sources.push(surrounding + text.slice(offset));
  const candidates: string[] = [];
  for (const source of sources) {
    candidates.push(source);
    let start = -1;
    let depth = 0;
    let quoted = false;
    let escaped = false;
    for (let i = 0; i < source.length; i += 1) {
      const char = source[i];
      if (quoted) {
        if (escaped) escaped = false;
        else if (char === '\\') escaped = true;
        else if (char === '"') quoted = false;
        continue;
      }
      if (char === '"') { quoted = true; continue; }
      if (char === '{' || char === '[') {
        if (depth === 0) start = i;
        depth += 1;
      } else if ((char === '}' || char === ']') && depth > 0) {
        depth -= 1;
        if (depth === 0 && start >= 0) candidates.push(source.slice(start, i + 1));
      }
    }
  }
  return candidates;
}

/** Called only for syntactically valid JSON. JSON.parse alone silently drops duplicate keys. */
function hasDuplicateKeys(text: string): boolean {
  const stack: (Set<string> | null)[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '{') stack.push(new Set<string>());
    else if (char === '[') stack.push(null);
    else if (char === '}' || char === ']') stack.pop();
    else if (char === '"') {
      const start = i;
      let escaped = false;
      for (i += 1; i < text.length; i += 1) {
        if (escaped) escaped = false;
        else if (text[i] === '\\') escaped = true;
        else if (text[i] === '"') break;
      }
      let next = i + 1;
      while (next < text.length && /\s/.test(text[next])) next += 1;
      const keys = stack[stack.length - 1];
      if (text[next] === ':' && keys) {
        const key = JSON.parse(text.slice(start, i + 1)) as string;
        if (keys.has(key)) return true;
        keys.add(key);
      }
    }
  }
  return false;
}

const fitShapeFields = new Set([
  'status', 'categories', 'strengths', 'gaps', 'matchedStrengths', 'matched_strengths', 'gapsToAddress', 'gaps_to_address',
  'overallScore', 'overall_score', 'fitAssessment', 'fit_assessment', 'assessment', 'result', 'data',
]);

/** Repair presentation drift only. Missing scores, categories, and evidence stay invalid. */
export function parseFitAssessmentOutput(raw: string): ModelJsonParseResult<FitOutput> {
  let parsedJson = false;
  const matches: FitOutput[] = [];
  const identities = new Set<string>();
  let invalidCandidate = false;
  for (const candidate of fitJsonCandidates(raw)) {
    let value: unknown;
    try { value = JSON.parse(candidate); } catch { continue; }
    parsedJson = true;
    if (hasDuplicateKeys(candidate)) return { status: 'invalid-format' };
    const result = fitAssessmentModelOutput.safeParse(normalize(value));
    if (!result.success) {
      if (Array.isArray(value) || (record(value) && Object.keys(value).some(key => fitShapeFields.has(key)))) invalidCandidate = true;
      continue;
    }
    const identity = JSON.stringify(result.data);
    if (!identities.has(identity)) { identities.add(identity); matches.push(result.data); }
  }
  if (matches.length === 1 && !invalidCandidate) return { status: 'ok', data: matches[0] };
  return { status: parsedJson ? 'invalid-format' : 'invalid-json' };
}
