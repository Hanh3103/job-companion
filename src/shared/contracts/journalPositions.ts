import type { JournalAssignment, JournalPosition } from './journal';
import { isJournalDate, addJournalDays } from './journalCalendar';

/** Live attribution only; stored content and historical title snapshots stay untouched. */
export function resolveJournalPosition(date: string, positions: readonly JournalPosition[], hint?: JournalAssignment): JournalAssignment {
  if (!isJournalDate(date)) return null;
  const matches = positions.filter(position => position.start <= date && (position.end === null || position.end >= date));
  const position = matches.length === 1 ? matches[0] : matches.find(position => position.id === hint?.id);
  return position ? { id: position.id, title: position.title } : null;
}
export function currentJournalPosition(positions: readonly JournalPosition[]): JournalPosition | undefined {
  const latestFirst = [...positions].sort((a, b) => b.start.localeCompare(a.start) || a.id.localeCompare(b.id));
  return latestFirst.find(position => position.end === null) ?? latestFirst[0];
}
export function matchesJournalPosition(position: JournalAssignment, filter: string): boolean {
  return filter === 'all' || (filter === 'unassigned' ? position === null : position?.id === filter);
}

/** Recap metadata spans a week; individual snapshots still resolve on their own dates. */
export function resolveJournalWeekPosition(monday: string, positions: readonly JournalPosition[], hint?: JournalAssignment): JournalAssignment {
  const firstDay = resolveJournalPosition(monday, positions, hint);
  if (firstDay || !isJournalDate(monday)) return firstDay;
  const end = addJournalDays(monday, 6);
  const matches = positions.filter(position => position.start <= end && (position.end === null || position.end >= monday));
  const position = matches.length === 1 ? matches[0] : matches.find(position => position.id === hint?.id);
  return position ? { id: position.id, title: position.title } : null;
}
