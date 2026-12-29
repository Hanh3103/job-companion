import type { DatabaseSync } from 'node:sqlite';

/** Test fixtures only: reconstruct the real pre-v12 journal before setting an older user_version. */
export function restorePreRelationalJournal(database: DatabaseSync): void {
  database.exec(`
    DROP TABLE IF EXISTS journal_review_evidence;
    DROP TABLE IF EXISTS journal_review_positions;
    DROP TABLE IF EXISTS journal_reviews;
    DROP TABLE IF EXISTS journal_notes;
    DROP TRIGGER IF EXISTS journal_position_fields_insert;
    DROP TRIGGER IF EXISTS journal_position_fields_update;
  `);
  const columns = database.prepare('PRAGMA table_info(journal_positions)').all();
  for (const column of ['is_historical','archived_at','target_role','end_date','start_date','title']) {
    if (columns.some(item => item.name === column)) database.exec('ALTER TABLE journal_positions DROP COLUMN ' + column);
  }
}
