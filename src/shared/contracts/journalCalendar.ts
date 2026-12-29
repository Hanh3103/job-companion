/** Arithmetic operates on civil components, never on an OS-local instant. */
export function isCivilDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0001-01-01' || value > '9999-12-31') return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Reserve boundary years so full weeks can be displayed around selectable dates. */
export function isJournalDate(value: string): boolean {
  return isCivilDate(value) && value >= '0100-01-01' && value <= '9998-12-31';
}

export function todayDate(): string {
  const now = new Date();
  return [String(now.getFullYear()).padStart(4, '0'), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

export function addJournalDays(value: string, days: number): string {
  if (!isCivilDate(value)) throw new Error('Invalid calendar date.');
  const date = new Date(value + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  const result = date.toISOString().slice(0, 10);
  if (!isCivilDate(result)) throw new Error('Date is outside the supported calendar.');
  return result;
}

export function journalWeekday(value: string): number {
  if (!isCivilDate(value)) throw new Error('Invalid calendar date.');
  return new Date(value + 'T12:00:00Z').getUTCDay();
}

export function journalMonday(value: string): string {
  return addJournalDays(value, -((journalWeekday(value) + 6) % 7));
}

export function inJournalRange(date: string, from: string, to: string): boolean {
  return date >= from && date <= to;
}
