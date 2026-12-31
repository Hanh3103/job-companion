import { z } from 'zod';
import { sourceRequestSchema, type DayInput, type WeekInput, type JournalSources } from '../../../shared/contracts/journal';
import { addJournalDays, journalMonday, journalWeekday } from '../../../shared/contracts/journalCalendar';
import { JournalError, JournalRepository } from './journalRepository';
import { resolveJournalPosition, resolveJournalEvidencePosition, matchesJournalPosition } from '../../../shared/contracts/journalPositions';

/** Metadata is derived only from canonical saved revisions; drafts never affect counts. */
export function journalSources(repository: JournalRepository, request: z.infer<typeof sourceRequestSchema>): JournalSources {
  const positions = repository.positions().positions;
  const result: JournalSources = { records: 0, items: 0, weekdays: 0, weekends: 0, inventoryTruncated: false, revisions: [] };
  if (request.kind === 'week' && journalMonday(request.monday) !== request.monday) throw new JournalError('VALIDATION', 'Choose a Monday.');
  if (request.kind === 'review' && request.from > request.to) throw new JournalError('VALIDATION', 'From must be on or before To.');
  const from = request.kind === 'week' ? request.monday : request.from;
  const to = request.kind === 'week' ? addJournalDays(request.monday, 6) : request.to;
  const kind = request.kind === 'week' ? 'day' : 'week';
  const lower = request.kind === 'review' ? journalMonday(from) : from;
  const rows = repository.database.prepare('SELECT DISTINCT record_key FROM journal_notes WHERE record_kind=? AND kind=? AND note_date>=? AND note_date<=? ORDER BY record_key').all(kind, request.kind === 'week' ? 'day' : 'result', lower, to);
  for (const row of rows) {
    const record = repository.get(kind, z.string().parse(row.record_key));
    if (!record?.input) continue;
    if (request.kind === 'week') {
      const input = record.input as DayInput;
      if (input.date < from || !input.done.trim()) continue;
      result.records += 1;
      if ([0, 6].includes(journalWeekday(input.date))) result.weekends += 1;
      else result.weekdays += 1;
      result.items += 1;
      if (result.revisions.length < 200) result.revisions.push({ kind: 'day', key: record.key, revision: record.revision, itemId: null, date: input.date, position: resolveJournalPosition(input.date, positions, input.position) });
      else result.inventoryTruncated = true;
    } else {
      const input = record.input as WeekInput;
      if (addJournalDays(input.monday, 6) < from) continue;
      const eligible = input.results.filter(item => item.starred && item.action.trim() && item.date >= from && item.date <= to
        && matchesJournalPosition(resolveJournalEvidencePosition(item, positions), request.filter));
      if (eligible.length) result.records += 1;
      result.items += eligible.length;
      for (const item of eligible) {
        if (result.revisions.length < 200) result.revisions.push({ kind: 'week', key: record.key, revision: record.revision, itemId: item.id, date: item.date, position: resolveJournalEvidencePosition(item, positions) });
        else result.inventoryTruncated = true;
      }
    }
  }
  return result;
}
