import type { DatabaseSync } from 'node:sqlite';

/** v9 positions had no audit columns. These timestamps record their migration, not a guessed past creation time. */
export function migrateJournalAudit(database: DatabaseSync, now = new Date().toISOString()): void {
  database.exec("ALTER TABLE journal_positions ADD COLUMN created_at TEXT NOT NULL DEFAULT ''; ALTER TABLE journal_positions ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';");
  database.prepare('UPDATE journal_positions SET created_at=?,updated_at=?').run(now, now);
  database.exec("CREATE INDEX journal_reviews_by_end ON journal_records(json_extract(data, '$.to') DESC,updated_at DESC,record_key) WHERE kind='review' AND data IS NOT NULL;");
}
