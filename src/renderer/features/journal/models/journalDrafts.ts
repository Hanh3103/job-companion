import {
  type DayInput, type WeekInput, type ReviewInput, type JournalAssignment,
  type JournalDay, type JournalWeek, type JournalReview, type JournalPosition,
} from '../../../../shared/contracts/journal';
import { todayDate, journalMonday, isJournalDate } from '../../../../shared/contracts/journalCalendar';
import { resolveJournalWeekPosition, resolveJournalPosition, resolveJournalEvidencePosition, currentJournalPosition, matchesJournalPosition } from '../../../../shared/contracts/journalPositions';

export type DayDraft = Omit<DayInput, 'position'> & { position: JournalAssignment | undefined };
export type ResultDraft = Omit<WeekInput['results'][number], 'position'> & { position: JournalAssignment | undefined; draftKey: string };
export type WeekDraft = Omit<WeekInput, 'position' | 'results'> & { position: JournalAssignment | undefined; results: ResultDraft[] };
export type AchievementDraft = Omit<ReviewInput['achievements'][number], 'position'> & { position: JournalAssignment | undefined; draftKey: string };
export type ReviewDraft = Omit<ReviewInput, 'achievements'> & { achievements: AchievementDraft[] };
export type DraftSnapshotPoint = { sourceKey: string; date: string; position: JournalAssignment; action: string; impact: string; proof: string };
export type DraftAchievementPoint = { sourceKey: string; sourceWeek: string; date: string; position: JournalAssignment; positionOverride?: boolean; achievement: string; impact: string; skill: string };
export type Editor<T> = { key: string | null; revision: number; input: T; baseline: string };
export type JournalTab = 'day' | 'week' | 'review';

export function editor<T>(key: string | null, revision: number, input: T): Editor<T> {
  return { key, revision, input, baseline: JSON.stringify(input) };
}
export function isDirty<T>(value: Editor<T>): boolean {
  return value.baseline !== JSON.stringify(value.input);
}
export function suggestedPosition(positions: JournalPosition[], from: string, to = from): JournalAssignment | undefined {
  const matches = positions.filter(position => position.start <= to && (position.end === null || position.end >= from));
  return matches.length === 1 ? { id: matches[0].id, title: matches[0].title } : undefined;
}
/** Resolve Day against the current timeline without rewriting its saved input. */
export function resolveDayPosition(assignment: JournalAssignment | undefined, date: string, positions: JournalPosition[]): JournalAssignment {
  return resolveJournalPosition(date, positions, assignment);
}
export function newDay(date: string, positions: JournalPosition[]): Editor<DayDraft> {
  // Day has no position picker: use the sole active timeline period; a position is required.
  return editor(date, 0, { date, done: '', proof: '', blocker: '', promotionPoint: false, position: suggestedPosition(positions, date) ?? undefined });
}
export function newWeek(monday: string, positions: JournalPosition[]): Editor<WeekDraft> {
  return editor(monday, 0, {
    monday, position: resolveJournalWeekPosition(monday, positions) ?? undefined, results: [],
    notes: { beyondRole: '', feedback: '', problemSolved: '', learned: '', nextFocus: '' },
  });
}
export function currentActivePosition(positions: JournalPosition[]): JournalPosition | undefined {
  return currentJournalPosition(positions);
}

export function newReview(activePosition?: JournalPosition): Editor<ReviewDraft> {
  const year = todayDate().slice(0, 4);
  const from = activePosition?.start ?? year + '-01-01';
  const to = activePosition?.end ?? (activePosition ? todayDate() : year + '-12-31');
  return editor(null, 0, {
    from,
    to,
    currentRole: '',
    targetRole: '',
    achievements: [],
    reflections: { previousGoals: '', nextResponsibilities: '', feedback: '', improving: '', nextGoals: '' },
    talking: { open: '', evidence: '', ask: '', ifNotYet: '', close: '' },
  });
}
export function savedDay(record: JournalDay | null, date: string, positions: JournalPosition[]): Editor<DayDraft> {
  if (!record?.input) return { ...newDay(date, positions), revision: record?.revision ?? 0 };
  return editor(record.key, record.revision, record.input);
}
export function toggleDayPromotionInput(date: string, positions: JournalPosition[], record: JournalDay | null): { action: 'save' | 'delete'; input: DayInput } | null {
  const current = record?.input ?? null;
  const promotionPoint = !(current?.promotionPoint ?? false);
  if (current) {
    return { action: !current.done.trim() && !promotionPoint ? 'delete' : 'save', input: { ...current, promotionPoint } };
  }
  const fresh = newDay(date, positions).input;
  // A promotion-only marker still requires a resolvable position on the timeline.
  if (!fresh.position) return null;
  return { action: 'save', input: { ...fresh, position: fresh.position, promotionPoint } };
}
export function savedWeek(record: JournalWeek | null, monday: string, positions: JournalPosition[]): Editor<WeekDraft> {
  if (!record?.input) return { ...newWeek(monday, positions), revision: record?.revision ?? 0 };
  return editor(record.key, record.revision, { ...record.input, results: record.input.results.map(result => ({ ...result, draftKey: result.storageKey ?? result.id ?? crypto.randomUUID() })) });
}
export const WEEK_DRAFT_SYSTEM_PROMPT = "You are summarizing a software engineer's daily work journal entries for a single week into promotion-ready Weekly Snapshots and Weekly Notes & Growth.\n\nInputs provided:\n\nActive week range and active job title (for example, Software Engineer II).\nMonday–Friday daily entries, each with: date, done (what was completed), proof (links, metrics, or feedback), blocker (optional), and promotionPoint (true or false).\nRules:\n\nSynthesize, don't just copy: Merge related daily tasks into distinct, outcome-focused snapshots. Prioritize entries marked promotionPoint: true and entries with concrete metrics, PRs, or stakeholder feedback.\nStay strictly factual: Only use facts, numbers, PRs, and quotes present in the daily entries. Never invent metrics or proof; if no proof was logged, leave proof empty.\nKeep each snapshot scannable:\nsource: Contributing day label(s) (e.g., Monday, Dec 28).\nwhatIDid: One concise sentence describing the deliverable or action.\nwhatChanged: One concise sentence describing the measurable outcome or team impact.\nproof: Exact PR, ticket, metric, or feedback quote from the daily log.\nExtract weekly reflection signals (only when supported by the daily notes):\nproblemSolved: Unblocked issues or resolved incidents.\nfeedback: Any peer, PM, or manager praise.\nbeyondRole: Mentoring, reviews, or cross-team work.\nnextFocus: Carry-over items or unresolved blockers.\nOutput: Return a structured JSON object with snapshots (array of { source, whatIDid, whatChanged, proof }) and notes ({ beyondRole, feedback, problemSolved, learned, nextFocus }) so the user can review, edit, or discard the draft before adding it to their week without overwriting existing entries.";

/** Local draft proposals derive only from saved daily entries; nothing is invented for impact. */
export function draftWeekPoints(records: JournalDay[], positions: JournalPosition[]): DraftSnapshotPoint[] {
  return records
    .filter(record => Boolean(record.input?.done.trim()))
    .sort((first, second) => first.key.localeCompare(second.key))
    .map(record => {
      const saved = record.input!;
      const position = resolveJournalPosition(saved.date, positions, saved.position);
      return {
        sourceKey: record.key + ':' + record.revision,
        date: saved.date,
        position,
        action: Array.from(saved.done.trim()).slice(0, 1000).join(''),
        impact: '',
        proof: saved.proof.trim(),
      };
    });
}
/** Append valid proposals once each without replacing existing snapshots. */
export function appendDraftPoints(input: WeekDraft, points: readonly DraftSnapshotPoint[], positions?: JournalPosition[]): WeekDraft {
  // A deliberate reclassification does not make unchanged source content new evidence.
  const overriddenContent = new Set(input.results.filter(result => result.positionOverride).map(result => JSON.stringify([
    result.date, result.action, result.impact, result.proof,
  ])));
  const signatures = new Set(input.results.map(result => JSON.stringify([
    result.date, (positions ? resolveJournalEvidencePosition(result, positions) : result.position)?.id ?? null, result.action, result.impact, result.proof, false,
  ])));
  const seen = new Set<string>();
  const additions: ResultDraft[] = [];
  for (const point of points) {
    const action = point.action.trim();
    if (!action || seen.has(point.sourceKey)) continue;
    seen.add(point.sourceKey);
    const signature = JSON.stringify([point.date, point.position?.id ?? null, action, point.impact, point.proof, false]);
    if (signatures.has(signature) || overriddenContent.has(JSON.stringify([point.date, action, point.impact, point.proof]))) continue;
    signatures.add(signature);
    additions.push({
      id: null,
      draftKey: crypto.randomUUID(),
      date: point.date,
      position: point.position,
      action,
      impact: point.impact,
      proof: point.proof,
      starred: false,
    });
  }
  return additions.length ? { ...input, results: [...input.results, ...additions] } : input;
}
/** Year draft proposals derive only from saved starred weekly snapshots in the review window. */
export function draftYearAchievements(records: JournalWeek[], options: { from: string; to: string; filter: string; positions: JournalPosition[] }): DraftAchievementPoint[] {
  const { from, to, filter, positions } = options;
  const points: DraftAchievementPoint[] = [];
  for (const record of [...records].sort((first, second) => first.key.localeCompare(second.key))) {
    if (!record.input) continue;
    record.input.results.forEach((result, index) => {
      if (!result.starred || result.date < from || result.date > to) return;
      const position = resolveJournalEvidencePosition(result, positions);
      if (!matchesJournalPosition(position, filter)) return;
      const achievement = result.action.trim();
      if (!achievement) return;
      const impact = [result.impact.trim(), result.proof.trim()].filter(Boolean).join(' · Proof: ');
      points.push({
        sourceKey: record.key + ':' + record.revision + ':' + (result.storageKey ?? result.id ?? index),
        sourceWeek: record.key,
        date: result.date,
        position,
        ...(result.positionOverride ? { positionOverride: true } : {}),
        achievement,
        impact,
        skill: '',
      });
    });
  }
  return points;
}
/** Append valid proposals once each while respecting the review's five-slot cap. */
export function appendDraftAchievements(input: ReviewDraft, points: readonly DraftAchievementPoint[], limit = 5, positions?: JournalPosition[]): ReviewDraft {
  const overriddenContent = new Set(input.achievements.filter(item => item.positionOverride).map(item => JSON.stringify([
    item.date, item.achievement.trim(), item.impact.trim(), item.skill.trim(),
  ])));
  const signatures = new Set(input.achievements.map(item => JSON.stringify([
    item.date, (positions ? resolveJournalEvidencePosition(item, positions) : item.position)?.id ?? null, item.achievement.trim(), item.impact.trim(), item.skill.trim(),
  ])));
  const seen = new Set<string>();
  const additions: AchievementDraft[] = [];
  let total = input.achievements.length;
  for (const point of points) {
    if (total >= limit) break;
    const achievement = point.achievement.trim();
    if (!achievement || seen.has(point.sourceKey)) continue;
    seen.add(point.sourceKey);
    const impact = point.impact.trim();
    const skill = point.skill.trim();
    const signature = JSON.stringify([point.date, point.position?.id ?? null, achievement, impact, skill]);
    if (signatures.has(signature) || overriddenContent.has(JSON.stringify([point.date, achievement, impact, skill]))) continue;
    signatures.add(signature);
    additions.push({
      id: null,
      draftKey: crypto.randomUUID(),
      date: point.date,
      position: point.position,
      ...(point.positionOverride ? { positionOverride: true } : {}),
      achievement,
      impact,
      skill,
      source: 'Starred week ' + point.sourceWeek,
    });
    total += 1;
  }
  return additions.length ? { ...input, achievements: [...input.achievements, ...additions] } : input;
}
export function savedReview(record: JournalReview): Editor<ReviewDraft> {
  if (!record.input) return newReview();
  return editor(record.key, record.revision, { ...record.input, achievements: record.input.achievements.map(item => ({ ...item, draftKey: item.storageKey ?? item.id ?? crypto.randomUUID() })) });
}
export function initialWeek(): string {
  return journalMonday(todayDate());
}
export function serializeWeek(input: WeekDraft): unknown {
  return { ...input, results: input.results.map(({ draftKey: _draftKey, ...result }) => result) };
}
export function serializeReview(input: ReviewDraft): unknown {
  return { ...input, achievements: input.achievements.map(({ draftKey: _draftKey, ...achievement }) => achievement) };
}

/** Keep draft content, but adopt identities from the version explicitly compared in the conflict dialog. */
export function reconcileJournalItem<T extends { id: string | null; storageKey?: string }>(held: T, saved: readonly { id: string | null; storageKey?: string }[]): T {
  const existing = held.storageKey ? saved.find(item => item.storageKey === held.storageKey)
    : held.id ? saved.find(item => item.id === held.id && !item.storageKey) : undefined;
  return { ...held, id: existing?.id ?? null, storageKey: existing?.storageKey };
}

/** Manual cards open immediately; only new evidence receives these context defaults. */
export function newReviewAchievement(input: ReviewDraft, positions: JournalPosition[], filter: string, draftKey: string, limit = 5): AchievementDraft | null {
  if (!isJournalDate(input.from) || !isJournalDate(input.to) || input.from > input.to || (limit > 0 && input.achievements.length >= limit)) return null;
  let date = input.to;
  let position: JournalAssignment | undefined;
  if (filter === 'all') position = suggestedPosition(positions, date);
  else {
    const selected = positions.find(item => item.id === filter && item.start <= input.to && (item.end === null || item.end >= input.from));
    if (selected) {
      date = selected.end !== null && selected.end < input.to ? selected.end : input.to;
      position = { id: selected.id, title: selected.title };
    }
  }
  return { id: null, draftKey, date, position, achievement: '', impact: '', skill: '' };
}


