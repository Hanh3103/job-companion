import type { DatabaseSync } from 'node:sqlite';

export function migrateJournal(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE journal_records (
      kind TEXT NOT NULL CHECK(kind IN ('day','week','review')),
      record_key TEXT NOT NULL,
      data TEXT,
      revision INTEGER NOT NULL CHECK(revision > 0),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY(kind, record_key)
    );
    CREATE INDEX journal_records_by_date ON journal_records(kind, record_key DESC);
    CREATE INDEX journal_records_by_updated ON journal_records(kind, updated_at DESC, record_key);
    CREATE TABLE journal_positions (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
    CREATE TABLE journal_timeline (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
    INSERT INTO journal_timeline(id, revision) VALUES(1, 0);
    CREATE TABLE journal_operations (
      operation_id TEXT PRIMARY KEY NOT NULL,
      fingerprint TEXT NOT NULL,
      receipt TEXT NOT NULL
    );
  `);
}
