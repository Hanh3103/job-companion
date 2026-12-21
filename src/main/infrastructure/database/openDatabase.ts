import { DatabaseSync } from 'node:sqlite';
import { migratePipelineStatuses } from './pipelineMigration';

const versionTwoSchema = [
  'CREATE TABLE application_events (id TEXT PRIMARY KEY NOT NULL, application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE, kind TEXT NOT NULL, summary TEXT NOT NULL, occurred_at TEXT NOT NULL)',
  'CREATE INDEX application_events_by_application ON application_events(application_id, occurred_at, id)',
  'CREATE TABLE interviews (id TEXT PRIMARY KEY NOT NULL, application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE, data TEXT NOT NULL, starts_at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)',
  'CREATE INDEX interviews_by_application ON interviews(application_id, starts_at, id)',
  'CREATE TABLE application_entries (id TEXT PRIMARY KEY NOT NULL, application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)',
  'CREATE INDEX entries_by_application ON application_entries(application_id, created_at, id)',
];

const versionThreeSchema = [
  "CREATE TABLE base_cv (id TEXT PRIMARY KEY NOT NULL CHECK(id='default'), data TEXT NOT NULL, updated_at TEXT NOT NULL)",
  'CREATE TABLE cv_drafts (application_id TEXT PRIMARY KEY NOT NULL REFERENCES applications(id) ON DELETE CASCADE, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)',
];

const resumeFilesSchema = "CREATE TABLE resume_files (id TEXT PRIMARY KEY NOT NULL, application_id TEXT UNIQUE REFERENCES applications(id) ON DELETE CASCADE, name TEXT NOT NULL, size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 8388608), content BLOB NOT NULL, updated_at TEXT NOT NULL, CHECK((id='master' AND application_id IS NULL) OR (application_id IS NOT NULL AND id=application_id)))";

const resumeProgressSchema = 'CREATE TABLE resume_progress (application_id TEXT PRIMARY KEY NOT NULL REFERENCES applications(id) ON DELETE CASCADE, data TEXT NOT NULL, updated_at TEXT NOT NULL)';

function runMigration(database: DatabaseSync, migrate: () => void): void {
  database.exec('BEGIN IMMEDIATE');
  try {
    migrate();
    database.exec('COMMIT');
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

/** Each migration is atomic; status migration preserves application timestamps and history. */
export function openDatabase(filename: string): DatabaseSync {
  const database = new DatabaseSync(filename);

  try {
    database.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');

    const row = database.prepare('PRAGMA user_version').get();
    let version = row?.user_version;

    if (typeof version !== 'number' || version < 0 || version > 6) {
      throw new Error('Unsupported database version');
    }

    if (version < 2) {
      runMigration(database, () => {
        if (version === 0) {
          database.exec(
            'CREATE TABLE applications(id TEXT PRIMARY KEY,data TEXT NOT NULL,'
              + 'created_at TEXT NOT NULL,updated_at TEXT NOT NULL)',
          );
        }

        for (const statement of versionTwoSchema) database.exec(statement);
        database.exec('PRAGMA user_version=2');
      });
      version = 2;
    }

    if (version < 3) {
      runMigration(database, () => {
        for (const statement of versionThreeSchema) database.exec(statement);
        database.exec('PRAGMA user_version=3');
      });
      version = 3;
    }

    if (version < 4) {
      runMigration(database, () => {
        migratePipelineStatuses(database);
        database.exec('PRAGMA user_version=4');
      });
      version = 4;
    }

    if (version < 5) {
      runMigration(database, () => {
        database.exec(resumeFilesSchema);
        database.exec('PRAGMA user_version=5');
      });
      version = 5;
    }

    if (version < 6) {
      runMigration(database, () => {
        database.exec(resumeProgressSchema);
        database.exec('PRAGMA user_version=6');
      });
    }

    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
