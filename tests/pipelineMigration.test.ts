import { restorePreRelationalJournal } from './helpers/preRelationalJournal';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { applicationInput, emptyApplication, statuses } from '../src/shared/contracts/application';
import { openDatabase, currentDatabaseVersion } from '../src/main/infrastructure/database/openDatabase';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { createLegacyBaseCvTable } from './helpers/legacyBaseCv';

const input = { ...emptyApplication(), position: 'Developer', company: 'Example', appliedDate: '2026-12-01' };
const dropJournal = 'DROP TABLE journal_operations; DROP TABLE journal_timeline; DROP TABLE journal_positions; DROP TABLE journal_records;';
const pairs = [
  ['Saved', 'Backlog'], ['Wishlist', 'Backlog'], ['Applied', 'Resume'],
  ['Interviewing', 'Interview'], ['Offer', 'Offer'], ['Rejected', 'Rejected'], ['Withdrawn', 'Discard'],
] as const;

test('the pipeline contract has six stages and an explicit optional current interview stage', () => {
  assert.deepEqual([...statuses], ['Backlog', 'Resume', 'Interview', 'Offer', 'Rejected', 'Discard']);
  assert.equal(applicationInput.parse(input).interviewStage, '');
  assert.equal(applicationInput.safeParse({ ...input, status: 'Interview', interviewStage: 'Technical' }).success, true);
  assert.equal(applicationInput.safeParse({ ...input, interviewStage: 'Invented' }).success, false);
  assert.equal(applicationInput.safeParse({ ...input, status: 'Applied' }).success, false);
});

test('version-four migration maps legacy stages and preserves dates, history, and resume data across reopen', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-pipeline-'));
  const filename = path.join(directory, 'applications.sqlite');
  let database: DatabaseSync | undefined;
  try {
    database = openDatabase(filename);
    const repository = new SqliteApplicationRepository(database);
    const history = new SqliteActivityRepository(database);
    const applications = new ApplicationService(repository, history);
    const records = pairs.map(([legacy, expected]) => {
      const record = applications.create(input);
      const { interviewStage: _stage, ...legacyInput } = input;
      database!.prepare('UPDATE applications SET data=? WHERE id=?').run(JSON.stringify({ ...legacyInput, status: legacy }), record.id);
      return { record, expected };
    });
    const first = records[0]!.record;
    database.prepare('INSERT INTO cv_drafts VALUES(?,?,?,?)').run(first.id, JSON.stringify({
      title: 'Personal draft', targetRole: 'Developer', language: 'English', content: 'Keep this resume', notes: 'Keep notes',
    }), first.createdAt, first.updatedAt);
    const beforeHistory = history.events(first.id);
    const beforeDraft = database.prepare('SELECT * FROM cv_drafts WHERE application_id=?').get(first.id);
    createLegacyBaseCvTable(database);
    restorePreRelationalJournal(database);
    database.exec(dropJournal + 'DROP TABLE application_master_resumes; DROP TABLE master_resume_files; DROP TABLE master_resumes; DROP TABLE practice_answers; DROP TABLE interview_prep_notes; DROP TABLE interview_progress; DROP TABLE personal_questions; DROP TABLE resume_progress; DROP TABLE resume_files; PRAGMA user_version=3');
    database.close();
    database = undefined;
    database = openDatabase(filename);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    const reopened = new SqliteApplicationRepository(database);
    for (const { record, expected } of records) {
      const actual = reopened.findById(record.id);
      assert.equal(actual?.status, expected);
      assert.equal(actual?.interviewStage, '');
      assert.equal(actual?.appliedDate, record.appliedDate);
      assert.equal(actual?.createdAt, record.createdAt);
      assert.equal(actual?.updatedAt, record.updatedAt);
    }
    assert.deepEqual(new SqliteActivityRepository(database).events(first.id), beforeHistory);
    assert.deepEqual(database.prepare('SELECT * FROM cv_drafts WHERE application_id=?').get(first.id), beforeDraft);
    database.close();
    database = undefined;
    database = openDatabase(filename);
    assert.equal(new SqliteApplicationRepository(database).list().length, records.length);
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('an unsupported stored stage rolls back all earlier status mappings and leaves schema version three', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-pipeline-failure-'));
  const filename = path.join(directory, 'applications.sqlite');
  let database: DatabaseSync | undefined;
  try {
    database = openDatabase(filename);
    const firstData = JSON.stringify({ ...input, status: 'Applied' });
    database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run('first', firstData, 'created', 'updated');
    database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run('second', JSON.stringify({ ...input, status: 'Unknown' }), 'created', 'updated');
    createLegacyBaseCvTable(database);
    restorePreRelationalJournal(database);
    database.exec(dropJournal + 'DROP TABLE application_master_resumes; DROP TABLE master_resume_files; DROP TABLE master_resumes; DROP TABLE practice_answers; DROP TABLE interview_prep_notes; DROP TABLE interview_progress; DROP TABLE personal_questions; DROP TABLE resume_progress; DROP TABLE resume_files; PRAGMA user_version=3');
    database.close();
    database = undefined;
    assert.throws(() => openDatabase(filename));
    database = new DatabaseSync(filename);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 3);
    assert.equal(database.prepare('SELECT data FROM applications WHERE id=?').get('first')?.data, firstData);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM applications').get()?.count, 2);
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
