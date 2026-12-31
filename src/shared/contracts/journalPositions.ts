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

/** Explicit evidence choices override date resolution; unmarked legacy assignments remain hints. */
export function resolveJournalEvidencePosition(item: { date: string; position?: JournalAssignment; positionOverride?: boolean }, positions: readonly JournalPosition[]): JournalAssignment {
  if (!item.positionOverride) return resolveJournalPosition(item.date, positions, item.position);
  const selected = positions.find(position => position.id === item.position?.id);
  // Retain a historical explicit choice if its timeline entry no longer exists.
  return selected ? { id: selected.id, title: selected.title } : item.position ?? null;
}

/** Describe every weekday transition without changing the recap's stored attribution. */
export function journalWeekPositionLabel(monday: string, positions: readonly JournalPosition[]): string {
  if (!isJournalDate(monday)) return 'Set position in Year';
  const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const segments: { position: JournalAssignment; weekday: string }[] = [];
  weekdays.forEach((weekday, index) => {
    const position = resolveJournalPosition(addJournalDays(monday, index), positions);
    if (!segments.length || segments[segments.length - 1].position?.id !== position?.id) segments.push({ position, weekday });
  });
  if (segments.length === 1) return segments[0].position?.title ?? 'Set position in Year';
  return segments.map(({ position, weekday }, index) => (position?.title ?? 'No position') + (index ? ' (from ' + weekday + ')' : '')).join(' → ');
}
