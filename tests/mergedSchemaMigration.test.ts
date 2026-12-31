import { restorePreRelationalJournal } from './helpers/preRelationalJournal';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase, currentDatabaseVersion } from '../src/main/infrastructure/database/openDatabase';
import { createLegacyBaseCvTable } from './helpers/legacyBaseCv';

const applicationId = '11111111-1111-4111-8111-111111111111';
const masterId = '22222222-2222-4222-8222-222222222222';
const timestamp = '2026-12-21T12:00:00.000Z';
const pdf = Buffer.from('%PDF-1.7\nFictional migration fixture');
const libraryTables = ['master_resumes', 'master_resume_files', 'application_master_resumes'];
const interviewTables = ['interview_progress', 'interview_prep_notes', 'personal_questions', 'practice_answers'];
const questionBankTables = ['personal_question_categories', 'master_answers', 'answer_variants', 'mock_answer_drafts'];
const dropLibrary = 'DROP TABLE application_master_resumes; DROP TABLE master_resume_files; DROP TABLE master_resumes; ALTER TABLE resume_files DROP COLUMN version;';
const dropJournal = 'DROP TABLE journal_operations; DROP TABLE journal_timeline; DROP TABLE journal_positions; DROP TABLE journal_records;';
const dropInterview = 'DROP TABLE practice_answers; DROP TABLE interview_prep_notes; DROP TABLE interview_progress; DROP TABLE personal_questions;';

function fixture(run: (database: DatabaseSync, filename: string) => void): void {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-merged-schema-'));
  let database: DatabaseSync | undefined;
  try {
    const filename = path.join(directory, 'fictional.sqlite');
    database = openDatabase(filename);
    run(database, filename);
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

function snapshot(database: DatabaseSync, tables: readonly string[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const table of tables) {
    result[table] = database.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
  }
  return result;
}

function seed(database: DatabaseSync): void {
  database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run(applicationId, '{}', timestamp, timestamp);
  createLegacyBaseCvTable(database);
  restorePreRelationalJournal(database);
  database.prepare('INSERT INTO base_cv VALUES(?,?,?)').run(
    'default', JSON.stringify({ content: 'Fictional reviewed legacy text', notes: 'Fictional notes' }), timestamp,
  );
  database.prepare('INSERT INTO resume_files(id,application_id,name,size,content,updated_at,version) VALUES(?,?,?,?,?,?,?)').run(
    'master', null, 'fictional-master.pdf', pdf.length, pdf, timestamp, '33333333-3333-4333-8333-333333333333',
  );
  database.prepare('INSERT INTO resume_files(id,application_id,name,size,content,updated_at,version) VALUES(?,?,?,?,?,?,?)').run(
    applicationId, applicationId, 'fictional-tailored.pdf', pdf.length, pdf, timestamp, '44444444-4444-4444-8444-444444444444',
  );
  database.prepare('INSERT INTO master_resumes(id,title,focus,latex,text,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run(
    masterId, 'Fictional saved master', '', '', 'Fictional reviewed master text', '', timestamp, timestamp,
  );
  database.prepare('INSERT INTO master_resume_files VALUES(?,?,?,?,?)').run(masterId, 'fictional.pdf', pdf.length, pdf, timestamp);
  database.prepare('INSERT INTO application_master_resumes VALUES(?,?)').run(applicationId, masterId);
  database.prepare('INSERT INTO interview_progress VALUES(?,?,?,?)').run(applicationId, 'HR', 'Preparing', timestamp);
  database.prepare('INSERT INTO interview_prep_notes VALUES(?,?,?,?)').run(applicationId, 'HR', '{"notes":"Fictional preparation"}', timestamp);
  database.prepare('INSERT INTO personal_questions VALUES(?,?,?,?,?)').run('fictional-question', 'HR', 'Fictional prompt', timestamp, timestamp);
  database.prepare('INSERT INTO practice_answers VALUES(?,?,?,?,?,?)').run(
    applicationId, 'personal', 'fictional-question', '{"answer":"Fictional practice"}', timestamp, timestamp,
  );
}

test('new databases contain all feature schemas at the current version', () => {
  fixture(database => {
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    for (const table of [...libraryTables, ...interviewTables, ...questionBankTables]) {
      assert.equal(database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()?.count, 0);
    }
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name='base_cv'").get()?.count, 0);
  });
});

test('version-twelve journal databases gain Question Bank tables without losing saved data', () => {
  fixture((database, filename) => {
    database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run(applicationId, '{}', timestamp, timestamp);
    database.exec('DROP TABLE mock_answer_drafts; DROP TABLE answer_variants; DROP TABLE master_answers; DROP TABLE personal_question_categories; PRAGMA user_version=12;');
    const migrated = openDatabase(filename);
    try {
      assert.equal(migrated.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
      for (const table of questionBankTables) {
        assert.equal(migrated.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get()?.count, 0);
      }
      assert.equal(migrated.prepare('SELECT COUNT(*) AS count FROM applications').get()?.count, 1);
      assert.equal(migrated.prepare("SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name LIKE 'journal_%'").get()?.count, 8);
    } finally {
      migrated.close();
    }
  });
});

for (const lineage of ['library', 'interview', 'both'] as const) {
  test(`version-seven ${lineage} databases preserve saved records and upgrade once`, () => {
    fixture((database, filename) => {
      seed(database);
      if (lineage === 'library') database.exec(dropInterview);
      if (lineage === 'interview') database.exec(dropLibrary);
      database.exec(dropJournal + 'PRAGMA user_version=7');
      const commonBefore = snapshot(database, ['applications']);
      const filesBefore = database.prepare('SELECT id,application_id,name,size,content,updated_at FROM resume_files ORDER BY id').all();
      const libraryBefore = lineage === 'interview' ? undefined : snapshot(database, libraryTables);
      const interviewBefore = lineage === 'library' ? undefined : snapshot(database, interviewTables);
      const versionsBefore = lineage === 'interview' ? undefined : database.prepare('SELECT id,version FROM resume_files ORDER BY id').all();
      const migrated = openDatabase(filename);
      try {
        assert.equal(migrated.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
        assert.deepEqual(snapshot(migrated, ['applications']), commonBefore);
        assert.equal(migrated.prepare("SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name='base_cv'").get()?.count, 0);
        assert.deepEqual(migrated.prepare('SELECT id,application_id,name,size,content,updated_at FROM resume_files ORDER BY id').all(), filesBefore);
        if (libraryBefore) assert.deepEqual(snapshot(migrated, libraryTables), libraryBefore);
        if (interviewBefore) assert.deepEqual(snapshot(migrated, interviewTables), interviewBefore);
        if (versionsBefore) assert.deepEqual(migrated.prepare('SELECT id,version FROM resume_files ORDER BY id').all(), versionsBefore);
        if (lineage === 'interview') {
          assert.equal(migrated.prepare('SELECT COUNT(*) AS count FROM master_resumes').get()?.count, 2);
          assert.equal(migrated.prepare('SELECT COUNT(*) AS count FROM master_resume_files').get()?.count, 1);
          assert.equal(migrated.prepare('SELECT COUNT(*) AS count FROM application_master_resumes').get()?.count, 0);
          assert.deepEqual(Buffer.from(migrated.prepare('SELECT content FROM master_resume_files').get()?.content as Uint8Array), pdf);
          assert.equal(migrated.prepare('SELECT text FROM master_resumes WHERE text<>?').get('')?.text, 'Fictional reviewed legacy text');
          for (const row of migrated.prepare('SELECT version FROM resume_files').all()) {
            assert.match(String(row.version), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
          }
        }
        assert.deepEqual(migrated.prepare('PRAGMA foreign_key_check').all(), []);
        const allBeforeReopen = snapshot(migrated, [...libraryTables, ...interviewTables, 'resume_files']);
        const reopened = openDatabase(filename);
        try {
          assert.deepEqual(snapshot(reopened, [...libraryTables, ...interviewTables, 'resume_files']), allBeforeReopen);
        } finally {
          reopened.close();
        }
      } finally {
        migrated.close();
      }
    });
  });
}

test('failed interview DDL rolls back new library imports, upload versions, and the version bump together', () => {
  fixture((database, filename) => {
    seed(database);
    database.exec(dropLibrary + dropInterview + 'PRAGMA user_version=7');
    database.exec('CREATE TABLE personal_questions(id TEXT PRIMARY KEY);');
    database.prepare('INSERT INTO personal_questions VALUES(?)').run('fictional-preserved-question');
    const before = snapshot(database, ['applications', 'base_cv', 'resume_files', 'personal_questions']);
    assert.throws(() => openDatabase(filename));
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 7);
    assert.deepEqual(snapshot(database, ['applications', 'base_cv', 'resume_files', 'personal_questions']), before);
    assert.equal(database.prepare('PRAGMA table_info(resume_files)').all().some(column => column.name === 'version'), false);
    for (const table of [...libraryTables, 'interview_progress', 'interview_prep_notes']) {
      assert.equal(database.prepare("SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name=?").get(table)?.count, 0);
    }
  });
});

test('an incomplete library schema is rejected without advancing version seven', () => {
  fixture((database, filename) => {
    seed(database);
    database.exec('DROP TABLE master_resume_files; PRAGMA user_version=7');
    const before = snapshot(database, ['master_resumes', 'application_master_resumes', 'resume_files']);
    assert.throws(() => openDatabase(filename), /Incomplete resume library schema/);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 7);
    assert.deepEqual(snapshot(database, ['master_resumes', 'application_master_resumes', 'resume_files']), before);
  });
});

test('future schema versions remain rejected without changing saved data', () => {
  fixture((database, filename) => {
    seed(database);
    database.exec('PRAGMA user_version=' + (currentDatabaseVersion + 1));
    const before = snapshot(database, ['applications', ...libraryTables, ...interviewTables]);
    assert.throws(() => openDatabase(filename), /Unsupported database version/);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion + 1);
    assert.deepEqual(snapshot(database, ['applications', ...libraryTables, ...interviewTables]), before);
  });
});
