import { migrateJournalRelations } from './journalRelationsMigration';
import { migrateJournalAudit } from './journalAuditMigration';
import { migrateJournal } from './journalMigration';
import { dropLegacyBaseCv } from './legacyBaseCvMigration';
import { migratePipelineStatuses } from './pipelineMigration';
import { migrateResumeLibrary } from './resumeLibraryMigration';
import { DatabaseSync } from 'node:sqlite';

export const currentDatabaseVersion = 13;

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

const interviewSchema = [
  "CREATE TABLE IF NOT EXISTS interview_progress (application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE, round TEXT NOT NULL CHECK(round IN ('HR','Behavioral','Technical')), status TEXT NOT NULL CHECK(status IN ('Not scheduled','Preparing','Coming up','Passed','Failed')), updated_at TEXT NOT NULL, PRIMARY KEY (application_id, round))",
  "CREATE TABLE IF NOT EXISTS interview_prep_notes (application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE, round TEXT NOT NULL CHECK(round IN ('HR','Behavioral','Technical')), data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (application_id, round))",
  "CREATE TABLE IF NOT EXISTS personal_questions (id TEXT PRIMARY KEY NOT NULL, round TEXT NOT NULL CHECK(round IN ('HR','Behavioral','Technical')), prompt TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
  'CREATE INDEX IF NOT EXISTS personal_questions_by_round ON personal_questions(round, created_at, id)',
  "CREATE TABLE IF NOT EXISTS practice_answers (application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE, question_source TEXT NOT NULL CHECK(question_source IN ('builtin','personal')), question_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (application_id, question_source, question_id))",
];

const questionBankSchema = [
  "CREATE TABLE IF NOT EXISTS personal_question_categories (question_id TEXT PRIMARY KEY NOT NULL REFERENCES personal_questions(id) ON DELETE CASCADE, category TEXT NOT NULL CHECK(category IN ('Behavioral','Technical','System Design','HR & Culture')))",
  "CREATE TABLE IF NOT EXISTS master_answers (question_source TEXT NOT NULL CHECK(question_source IN ('builtin','personal')), question_id TEXT NOT NULL, content TEXT NOT NULL, revision TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (question_source, question_id))",
  "CREATE TABLE IF NOT EXISTS answer_variants (application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE, round TEXT NOT NULL CHECK(round IN ('HR','Behavioral','Technical')), question_source TEXT NOT NULL CHECK(question_source IN ('builtin','personal')), question_id TEXT NOT NULL, framework TEXT NOT NULL, resolved_framework TEXT NOT NULL, origin TEXT NOT NULL CHECK(origin IN ('manual','ai')), content TEXT NOT NULL, revision TEXT NOT NULL, operation_id TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (application_id, round, question_source, question_id))",
  "CREATE TABLE IF NOT EXISTS mock_answer_drafts (application_id TEXT NOT NULL REFERENCES applications(id) ON DELETE CASCADE, round TEXT NOT NULL CHECK(round IN ('HR','Behavioral','Technical')), question_source TEXT NOT NULL CHECK(question_source IN ('builtin','personal')), question_id TEXT NOT NULL, draft_text TEXT NOT NULL, tailored_text TEXT NOT NULL, framework TEXT NOT NULL, origin TEXT NOT NULL CHECK(origin IN ('manual','ai')), updated_at TEXT NOT NULL, PRIMARY KEY (application_id, round, question_source, question_id))",
];

/** Each migration is atomic; status migration preserves application timestamps and history. */
export function openDatabase(filename: string): DatabaseSync {
  const database = new DatabaseSync(filename);
  try {
    database.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
    const row = database.prepare('PRAGMA user_version').get();
    let version = row?.user_version;
    if (typeof version !== 'number' || version < 0 || version > currentDatabaseVersion) {
      throw new Error('Unsupported database version');
    }
    if (version < 2) {
      database.exec('BEGIN IMMEDIATE');
      try {
        if (version === 0) {
          database.exec('CREATE TABLE applications(id TEXT PRIMARY KEY,data TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL)');
        }
        for (const statement of versionTwoSchema) database.exec(statement);
        database.exec('PRAGMA user_version=2');
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
      version = 2;
    }
    if (version < 3) {
      database.exec('BEGIN IMMEDIATE');
      try {
        for (const statement of versionThreeSchema) database.exec(statement);
        database.exec('PRAGMA user_version=3');
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
    if (version < 4) {
      database.exec('BEGIN IMMEDIATE');
      try {
        migratePipelineStatuses(database);
        database.exec('PRAGMA user_version=4');
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
    if (version < 5) {
      database.exec('BEGIN IMMEDIATE');
      try {
        database.exec("CREATE TABLE resume_files (id TEXT PRIMARY KEY NOT NULL, application_id TEXT UNIQUE REFERENCES applications(id) ON DELETE CASCADE, name TEXT NOT NULL, size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 8388608), content BLOB NOT NULL, updated_at TEXT NOT NULL, CHECK((id='master' AND application_id IS NULL) OR (application_id IS NOT NULL AND id=application_id)))");
        database.exec('PRAGMA user_version=5');
        database.exec('COMMIT');
      } catch (error) { database.exec('ROLLBACK'); throw error; }
    }
    if (version < 6) {
      database.exec('BEGIN IMMEDIATE');
      try {
        database.exec('CREATE TABLE resume_progress (application_id TEXT PRIMARY KEY NOT NULL REFERENCES applications(id) ON DELETE CASCADE, data TEXT NOT NULL, updated_at TEXT NOT NULL)');
        database.exec('PRAGMA user_version=6');
        database.exec('COMMIT');
      } catch (error) { database.exec('ROLLBACK'); throw error; }
    }
    if (version < 8) {
      database.exec('BEGIN IMMEDIATE');
      try {
        // Both pre-merge branches used version seven for different feature schemas.
        const libraryTables = database.prepare(
          "SELECT name FROM sqlite_schema WHERE type='table' AND name IN ('master_resumes','master_resume_files','application_master_resumes')",
        ).all();
        if (libraryTables.length === 0) {
          migrateResumeLibrary(database);
        } else if (libraryTables.length !== 3
          || !database.prepare('PRAGMA table_info(resume_files)').all().some(column => column.name === 'version')) {
          throw new Error('Incomplete resume library schema');
        }
        for (const statement of interviewSchema) {
          database.exec(statement);
        }
        database.exec('PRAGMA user_version=8');
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
    if (version < 9) {
      database.exec('BEGIN IMMEDIATE');
      try {
        migrateJournal(database);
        database.exec('PRAGMA user_version=9');
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
    if (version < 10) {
      database.exec('BEGIN IMMEDIATE');
      try {
        // A version-nine database may predate the journal feature on another branch.
        // Only create the journal when the entire feature schema is absent. Never
        // reconstruct a partial schema and risk hiding lost records or revisions.
        const journalTables = database.prepare(
          "SELECT name FROM sqlite_schema WHERE type='table' AND name IN ('journal_records','journal_positions','journal_timeline','journal_operations')",
        ).all();
        if (journalTables.length === 0) {
          migrateJournal(database);
        } else if (journalTables.length !== 4) {
          throw new Error('Incomplete journal schema. Existing data was not reset. Restore the missing journal tables from a backup before retrying.');
        }
        migrateJournalAudit(database);
        database.exec('PRAGMA user_version=10');
        database.exec('COMMIT');
      } catch (error) { database.exec('ROLLBACK'); throw error; }
    }
    if (version < 11) {
      database.exec('BEGIN IMMEDIATE');
      try {
        dropLegacyBaseCv(database);
        database.exec('PRAGMA user_version=11');
        database.exec('COMMIT');
      } catch (error) { database.exec('ROLLBACK'); throw error; }
    }
    if (version < 12) {
      database.exec('BEGIN IMMEDIATE');
      try {
        migrateJournalRelations(database);
        database.exec('PRAGMA user_version=12');
        database.exec('COMMIT');
      } catch (error) { database.exec('ROLLBACK'); throw error; }
    }
    if (version < 13) {
      database.exec('BEGIN IMMEDIATE');
      try {
        for (const statement of questionBankSchema) {
          database.exec(statement);
        }
        database.exec('PRAGMA user_version=13');
        database.exec('COMMIT');
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
