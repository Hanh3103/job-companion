import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  savedDayInputSchema, weekInputSchema, reviewInputSchema,
  type DayInput, type WeekInput, type ReviewInput, type JournalKind, type JournalAssignment,
} from '../../../shared/contracts/journal';

export type JournalAudit = { revision: number; createdAt: string; updatedAt: string };
const noteRow = z.object({
  id: z.string(), kind: z.enum(['day', 'week', 'result', 'achievement']),
  item_id: z.string().nullable(), note_date: z.string(), position_id: z.string().nullable(),
  position_title_snapshot: z.string().nullable(), content: z.string(), ordinal: z.number().int(),
});
const reviewRow = z.object({
  id: z.string(), period_start: z.string(), period_end: z.string(), current_role: z.string(), target_role: z.string(),
  reflections: z.string(), talking_points: z.string(), position_sections_present: z.number().int(),
});
const sectionRow = z.object({
  position_id: z.string().nullable(), position_title_snapshot: z.string().nullable(),
  reflections: z.string(), talking_points: z.string(), ordinal: z.number().int(), has_notes: z.number().int(),
});
function assignment(row: { position_id: string | null; position_title_snapshot: string | null }): JournalAssignment {
  return row.position_id === null ? null : { id: row.position_id, title: row.position_title_snapshot ?? '' };
}

/** A missing legacy position becomes an explicitly historical reference, never an invented timeline interval. */
function ensurePosition(database: DatabaseSync, position: JournalAssignment, now: string): void {
  if (!position || database.prepare('SELECT id FROM journal_positions WHERE id=?').get(position.id)) return;
  const observedAt = new Date().toISOString();
  database.prepare(`INSERT INTO journal_positions(id,data,created_at,updated_at,is_historical,archived_at)
    VALUES(?,?,?,?,1,?)`).run(position.id, JSON.stringify({ id: position.id, title: position.title, legacyReference: true, sourceUpdatedAt: now }), observedAt, observedAt, observedAt);
}
function scopeId(reviewId: string, position: JournalAssignment): string {
  return JSON.stringify([reviewId, position?.id ?? 'unassigned']);
}

/** Called inside the same transaction as the aggregate revision and operation receipt. */
export function syncJournalRecord(database: DatabaseSync, kind: JournalKind, key: string,
  input: DayInput | WeekInput | ReviewInput | null, audit: JournalAudit): void {
  database.prepare('DELETE FROM journal_notes WHERE record_kind=? AND record_key=?').run(kind, key);
  if (kind === 'review') database.prepare('DELETE FROM journal_reviews WHERE id=?').run(key);
  if (input === null) return;
  const itemKeys = new Set<string>();
  function note(noteKind: 'day' | 'week' | 'result' | 'achievement', itemId: string | null,
    ordinal: number, date: string, position: JournalAssignment, content: unknown, storageKey?: string, legacyIdentity = false): string {
    ensurePosition(database, position, audit.updatedAt);
    // Child identity is scoped to its saved aggregate; null legacy IDs retain a deterministic ordinal identity.
    const baseKey = noteKind === 'day' || noteKind === 'week' ? '' : itemId === null ? 'ordinal:' + ordinal : (legacyIdentity ? 'legacy:id:' : 'id:') + itemId;
    const itemKey = itemKeys.has(noteKind + ':' + baseKey) ? baseKey + '#duplicate:' + ordinal : baseKey;
    itemKeys.add(noteKind + ':' + itemKey);
    const id = storageKey ?? JSON.stringify([kind, key, noteKind, itemKey]);
    database.prepare(`INSERT INTO journal_notes
      (id,record_kind,record_key,kind,item_key,item_id,ordinal,note_date,position_id,position_title_snapshot,content,revision,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, kind, key, noteKind, itemKey, itemId, ordinal, date,
      position?.id ?? null, position?.title ?? null, JSON.stringify(content), audit.revision, audit.createdAt, audit.updatedAt);
    return id;
  }
  if (kind === 'day') {
    const day = savedDayInputSchema.parse(input);
    note('day', null, 0, day.date, day.position, { done: day.done, proof: day.proof, blocker: day.blocker, promotionPoint: day.promotionPoint });
    return;
  }
  if (kind === 'week') {
    const week = weekInputSchema.parse(input);
    note('week', null, 0, week.monday, week.position, week.notes);
    week.results.forEach((result, index) => {
      note('result', result.id, index, result.date, result.position,
        { action: result.action, impact: result.impact, proof: result.proof, starred: result.starred, ...(result.positionOverride ? { positionOverride: true } : {}) }, result.storageKey, week.results.filter(item => item.id === result.id).length > 1);
    });
    return;
  }
  const review = reviewInputSchema.parse(input);
  database.prepare(`INSERT INTO journal_reviews
    (id,record_kind,period_start,period_end,current_role,target_role,reflections,talking_points,position_sections_present)
    VALUES(?,'review',?,?,?,?,?,?,?)`).run(key, review.from, review.to, review.currentRole, review.targetRole,
    JSON.stringify(review.reflections), JSON.stringify(review.talking), review.positionSections === undefined ? 0 : 1);
  function section(position: JournalAssignment, ordinal: number, notes?: NonNullable<ReviewInput['positionSections']>[number]): string {
    ensurePosition(database, position, audit.updatedAt);
    const id = scopeId(key, position);
    database.prepare(`INSERT INTO journal_review_positions
      (id,review_id,scope_key,position_id,position_title_snapshot,reflections,talking_points,ordinal,has_notes)
      VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`).run(id, key, position?.id ?? 'unassigned', position?.id ?? null,
      position?.title ?? null, JSON.stringify(notes?.reflections ?? {}), JSON.stringify(notes?.talking ?? {}), ordinal, notes ? 1 : 0);
    return id;
  }
  review.positionSections?.forEach((entry, index) => section(entry.position, index, entry));
  review.achievements.forEach((achievement, index) => {
    const id = note('achievement', achievement.id, index, achievement.date, achievement.position,
      { achievement: achievement.achievement, impact: achievement.impact, skill: achievement.skill,
        ...(achievement.positionOverride ? { positionOverride: true } : {}),
        ...(achievement.source ? { source: achievement.source } : {}) }, achievement.storageKey, review.achievements.filter(item => item.id === achievement.id).length > 1);
    const reviewPositionId = section(achievement.position, index);
    database.prepare('INSERT INTO journal_review_evidence(review_position_id,note_id) VALUES(?,?)').run(reviewPositionId, id);
  });
}

/** The renderer's existing aggregates are projections over relational notes, not the legacy JSON payload. */
export function readJournalInput(database: DatabaseSync, kind: JournalKind, key: string): DayInput | WeekInput | ReviewInput {
  const notes = database.prepare('SELECT * FROM journal_notes WHERE record_kind=? AND record_key=? ORDER BY ordinal,id').all(kind, key).map(row => noteRow.parse(row));
  function legacyIdentity(row: z.infer<typeof noteRow>): { storageKey?: string } {
    const canonical = JSON.stringify([kind, key, row.kind, 'id:' + row.item_id]);
    return row.item_id === null || row.id !== canonical || notes.filter(note => note.kind === row.kind && note.item_id === row.item_id).length > 1
      ? { storageKey: row.id } : {};
  }
  if (kind === 'day') {
    const row = notes.find(note => note.kind === 'day');
    if (!row) throw new Error('Incomplete relational daily journal record. No data was reset.');
    return savedDayInputSchema.parse({ ...JSON.parse(row.content), date: row.note_date, position: assignment(row) });
  }
  if (kind === 'week') {
    const row = notes.find(note => note.kind === 'week');
    if (!row) throw new Error('Incomplete relational weekly journal record. No data was reset.');
    return weekInputSchema.parse({ monday: row.note_date, position: assignment(row), notes: JSON.parse(row.content),
      results: notes.filter(note => note.kind === 'result').map(result => ({ ...JSON.parse(result.content),
        ...legacyIdentity(result), id: result.item_id, date: result.note_date, position: assignment(result) })) });
  }
  const links = database.prepare(`SELECT e.note_id,p.review_id,p.position_id FROM journal_review_evidence e
    JOIN journal_review_positions p ON p.id=e.review_position_id
    JOIN journal_notes n ON n.id=e.note_id WHERE n.record_kind='review' AND n.record_key=?`).all(key);
  for (const note of notes.filter(item => item.kind === 'achievement')) {
    const matching = links.filter(link => link.note_id === note.id);
    if (matching.length !== 1 || matching[0].review_id !== key || matching[0].position_id !== note.position_id) {
      throw new Error('Incomplete journal review evidence links. No data was reset.');
    }
  }
  const row = reviewRow.parse(database.prepare('SELECT * FROM journal_reviews WHERE id=?').get(key));
  const sections = database.prepare('SELECT * FROM journal_review_positions WHERE review_id=? AND has_notes=1 ORDER BY ordinal,id').all(key).map(row => sectionRow.parse(row));
  return reviewInputSchema.parse({ from: row.period_start, to: row.period_end, currentRole: row.current_role, targetRole: row.target_role,
    reflections: JSON.parse(row.reflections), talking: JSON.parse(row.talking_points),
    ...(row.position_sections_present ? { positionSections: sections.map(section => ({ position: assignment(section),
      reflections: JSON.parse(section.reflections), talking: JSON.parse(section.talking_points) })) } : {}),
    achievements: notes.filter(note => note.kind === 'achievement').map(note => ({ ...JSON.parse(note.content),
      ...legacyIdentity(note), id: note.item_id, date: note.note_date, position: assignment(note) })) });
}
