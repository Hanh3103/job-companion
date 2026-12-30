import {
  type DayInput, type WeekInput, type ReviewInput, type JournalAssignment,
  type JournalDay, type JournalWeek, type JournalReview, type JournalPosition,
} from '../../../../shared/contracts/journal';
import { todayDate, journalMonday, addJournalDays, isJournalDate } from '../../../../shared/contracts/journalCalendar';

export type DayDraft = Omit<DayInput, 'position'> & { position: JournalAssignment | undefined };
export type ResultDraft = Omit<WeekInput['results'][number], 'position'> & { position: JournalAssignment | undefined; draftKey: string };
export type WeekDraft = Omit<WeekInput, 'position' | 'results'> & { position: JournalAssignment | undefined; results: ResultDraft[] };
export type AchievementDraft = Omit<ReviewInput['achievements'][number], 'position'> & { position: JournalAssignment | undefined; draftKey: string };
export type ReviewDraft = Omit<ReviewInput, 'achievements'> & { achievements: AchievementDraft[] };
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
export function newDay(date: string, positions: JournalPosition[]): Editor<DayDraft> {
  // Day has no position picker: use the sole active timeline period or explicit Unassigned.
  return editor(date, 0, { date, done: '', proof: '', blocker: '', promotionPoint: false, position: suggestedPosition(positions, date) ?? null });
}
export function newWeek(monday: string, positions: JournalPosition[]): Editor<WeekDraft> {
  return editor(monday, 0, {
    monday, position: suggestedPosition(positions, monday, addJournalDays(monday, 6)), results: [],
    notes: { beyondRole: '', feedback: '', problemSolved: '', learned: '', nextFocus: '' },
  });
}
export function newReview(): Editor<ReviewDraft> {
  const year = todayDate().slice(0, 4);
  return editor(null, 0, {
    from: year + '-01-01', to: year + '-12-31', currentRole: '', targetRole: '', achievements: [],
    reflections: { previousGoals: '', nextResponsibilities: '', feedback: '', improving: '', nextGoals: '' },
    talking: { open: '', evidence: '', ask: '', ifNotYet: '', close: '' },
  });
}
export function savedDay(record: JournalDay | null, date: string, positions: JournalPosition[]): Editor<DayDraft> {
  if (!record?.input) return { ...newDay(date, positions), revision: record?.revision ?? 0 };
  return editor(record.key, record.revision, record.input);
}
export function savedWeek(record: JournalWeek | null, monday: string, positions: JournalPosition[]): Editor<WeekDraft> {
  if (!record?.input) return { ...newWeek(monday, positions), revision: record?.revision ?? 0 };
  return editor(record.key, record.revision, { ...record.input, results: record.input.results.map(result => ({ ...result, draftKey: result.storageKey ?? result.id ?? crypto.randomUUID() })) });
}
export function savedReview(record: JournalReview): Editor<ReviewDraft> {
  if (!record.input) return newReview();
  return editor(record.key, record.revision, { ...record.input, achievements: record.input.achievements.map(item => ({ ...item, draftKey: item.storageKey ?? item.id ?? crypto.randomUUID() })) });
}
export function initialWeek(): string {
  return addJournalDays(journalMonday(todayDate()), -7);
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
export function newReviewAchievement(input: ReviewDraft, positions: JournalPosition[], filter: string, draftKey: string): AchievementDraft | null {
  if (!isJournalDate(input.from) || !isJournalDate(input.to) || input.from > input.to || input.achievements.length >= 5) return null;
  let date = input.to;
  let position: JournalAssignment | undefined;
  if (filter === 'unassigned') position = null;
  else if (filter === 'all') position = suggestedPosition(positions, date);
  else {
    const selected = positions.find(item => item.id === filter && item.start <= input.to && (item.end === null || item.end >= input.from));
    if (selected) {
      date = selected.end !== null && selected.end < input.to ? selected.end : input.to;
      position = { id: selected.id, title: selected.title };
    }
  }
  return { id: null, draftKey, date, position, achievement: '', impact: '', skill: '' };
}
