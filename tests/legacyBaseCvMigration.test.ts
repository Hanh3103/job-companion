import { restorePreRelationalJournal } from './helpers/preRelationalJournal';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase, currentDatabaseVersion } from '../src/main/infrastructure/database/openDatabase';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { CvService } from '../src/main/features/cv/cvService';
import { SqliteCvRepository } from '../src/main/features/cv/sqliteCvRepository';
import { saveResumeFile } from '../src/main/features/cv/resumeFileStorage';
import { emptyApplication } from '../src/shared/contracts/application';
import { emptyCvDraft } from '../src/shared/contracts/cv';
import { createLegacyBaseCvTable } from './helpers/legacyBaseCv';

const timestamp = '2026-12-21T12:00:00.000Z';
const legacyData = JSON.stringify({
  content: 'Fictional legacy resume text',
  notes: 'Fictional legacy notes',
});

function fixture(run: (filename: string) => void): void {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-base-cv-migration-'));
  try {
    run(path.join(directory, 'fictional.sqlite'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function tableExists(database: DatabaseSync, name: string): boolean {
  return database.prepare(
    "SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name=?",
  ).get(name)?.count !== 0;
}

function seedLegacySlot(database: DatabaseSync): void {
  createLegacyBaseCvTable(database);
  restorePreRelationalJournal(database);
  database.prepare('INSERT INTO base_cv VALUES(?,?,?)').run('default', legacyData, timestamp);
}

test('new databases omit the retired base_cv table', () => {
  const database = openDatabase(':memory:');
  try {
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    assert.equal(tableExists(database, 'base_cv'), false);
  } finally {
    database.close();
  }
});

test('version ten upgrade drops base_cv while preserving saved data', () => {
  fixture(filename => {
    let database: DatabaseSync | undefined;
    try {
      database = openDatabase(filename);
      seedLegacySlot(database);
      const applications = new ApplicationService(
        new SqliteApplicationRepository(database),
        new SqliteActivityRepository(database),
      );
      const application = applications.create({
        ...emptyApplication(),
        position: 'Backend Engineer',
        company: 'Fictional Company',
      });
      const cv = new CvService(new SqliteApplicationRepository(database), new SqliteCvRepository(database));
      cv.saveDraft(application.id, emptyCvDraft({
        title: 'Fictional draft',
        content: 'Fictional tailored content',
      }));
      saveResumeFile(
        database,
        { slot: 'tailored', applicationId: application.id },
        'fictional.pdf',
        Buffer.from('%PDF-1.7\nFictional resume'),
      );
      const before = {
        applications: database.prepare('SELECT * FROM applications ORDER BY id').all(),
        drafts: database.prepare('SELECT * FROM cv_drafts ORDER BY application_id').all(),
        files: database.prepare('SELECT * FROM resume_files ORDER BY id').all(),
      };
      database.exec('PRAGMA user_version=10');
      database.close();
      database = undefined;

      database = openDatabase(filename);
      assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
      assert.equal(tableExists(database, 'base_cv'), false);
      assert.deepEqual(database.prepare('SELECT * FROM applications ORDER BY id').all(), before.applications);
      assert.deepEqual(database.prepare('SELECT * FROM cv_drafts ORDER BY application_id').all(), before.drafts);
      assert.deepEqual(database.prepare('SELECT * FROM resume_files ORDER BY id').all(), before.files);

      database.close();
      database = openDatabase(filename);
      assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
      assert.equal(tableExists(database, 'base_cv'), false);
      assert.deepEqual(database.prepare('SELECT * FROM cv_drafts ORDER BY application_id').all(), before.drafts);
    } finally {
      database?.close();
    }
  });
});

test('failed base_cv drop rolls back and keeps version ten and legacy rows', () => {
  fixture(filename => {
    const database = openDatabase(filename);
    try {
      seedLegacySlot(database);
      database.exec('CREATE TABLE legacy_reference (id TEXT REFERENCES base_cv(id))');
      database.prepare('INSERT INTO legacy_reference VALUES(?)').run('default');
      database.exec('PRAGMA user_version=10');

      assert.throws(() => openDatabase(filename), /FOREIGN KEY constraint failed/);
      assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 10);
      assert.equal(tableExists(database, 'base_cv'), true);
      assert.equal(database.prepare('SELECT data FROM base_cv').get()?.data, legacyData);
      assert.equal(database.prepare('SELECT COUNT(*) AS count FROM legacy_reference').get()?.count, 1);
    } finally {
      database.close();
    }
  });
});

test('missing base_cv at version ten fails without advancing the schema', () => {
  fixture(filename => {
    const database = openDatabase(filename);
    try {
      database.exec('PRAGMA user_version=10');
      assert.throws(() => openDatabase(filename), /Legacy base_cv table is missing/);
      assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 10);
    } finally {
      database.close();
    }
  });
});

test('version seven upgrade imports legacy text before version eleven drops base_cv', () => {
  fixture(filename => {
    let database: DatabaseSync | undefined;
    try {
      database = openDatabase(filename);
      seedLegacySlot(database);
      database.exec(
        'DROP TABLE application_master_resumes; DROP TABLE master_resume_files; DROP TABLE master_resumes; ' +
        'DROP TABLE practice_answers; DROP TABLE interview_prep_notes; ' +
        'DROP TABLE interview_progress; DROP TABLE personal_questions; ' +
        'DROP TABLE journal_operations; DROP TABLE journal_timeline; ' +
        'DROP TABLE journal_positions; DROP TABLE journal_records; ' +
        'ALTER TABLE resume_files DROP COLUMN version; PRAGMA user_version=7',
      );
      database.close();
      database = undefined;

      database = openDatabase(filename);
      assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
      assert.equal(tableExists(database, 'base_cv'), false);
      assert.deepEqual(
        database.prepare('SELECT title, text, notes FROM master_resumes').all().map(row => ({ ...row })),
        [{ title: 'Imported resume text', text: 'Fictional legacy resume text', notes: 'Fictional legacy notes' }],
      );
    } finally {
      database?.close();
    }
  });
});
