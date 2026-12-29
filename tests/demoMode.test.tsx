import { describeStartupFailure } from '../src/main/infrastructure/startupFailure';
import { randomUUID } from 'node:crypto';
import { saveMaster, selectMaster } from '../src/main/features/cv/resumeLibraryRepository';
import { saveResumeProgress } from '../src/main/features/cv/resumeProgressStorage';
import { saveResumeFile } from '../src/main/features/cv/resumeFileStorage';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { renderToStaticMarkup } from 'react-dom/server';
import { emptyApplication } from '../src/shared/contracts/application';
import { openDatabase } from '../src/main/infrastructure/database/openDatabase';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { ActivityService } from '../src/main/features/activity/activityService';
import { readDemoOptions } from '../src/main/features/demo/demoOptions';
import { configureDemoProfile, type DemoProfile } from '../src/main/features/demo/demoProfile';
import { initializeDemoData } from '../src/main/features/demo/demoData';
import { DemoBanner } from '../src/renderer/components/layout/DemoBanner';

const clock = () => new Date('2026-12-21T12:00:00.000Z');

function addLibraryFixture(database: DatabaseSync, applicationId: string): void {
  const master = saveMaster(database, {
    operationId: randomUUID(), id: randomUUID(), revision: null,
    input: { title: '[Demo] Library fixture', focus: '', latex: 'Fictional source', text: 'Fictional reviewed text', notes: '' },
    file: { action: 'staged', token: randomUUID() },
  }, { name: 'demo-master.pdf', bytes: Buffer.from('%PDF-1.7') });
  selectMaster(database, { applicationId, masterId: master.id });
}
function addInterviewFixture(database: DatabaseSync, applicationId: string): void {
  const now = clock().toISOString();
  database.prepare('INSERT INTO interview_progress VALUES(?,?,?,?)').run(applicationId, 'HR', 'Preparing', now);
  database.prepare('INSERT INTO interview_prep_notes VALUES(?,?,?,?)').run(applicationId, 'HR', '{"notes":"Fictional demo preparation"}', now);
  database.prepare('INSERT INTO personal_questions VALUES(?,?,?,?,?)').run('fictional-demo-question', 'HR', 'Fictional demo prompt', now, now);
  database.prepare('INSERT INTO practice_answers VALUES(?,?,?,?,?,?)').run(applicationId, 'personal', 'fictional-demo-question', '{"answer":"Fictional demo answer"}', now, now);
}

function interviewRows(database: DatabaseSync) {
  return {
    progress: database.prepare('SELECT * FROM interview_progress ORDER BY rowid').all(),
    notes: database.prepare('SELECT * FROM interview_prep_notes ORDER BY rowid').all(),
    questions: database.prepare('SELECT * FROM personal_questions ORDER BY rowid').all(),
    answers: database.prepare('SELECT * FROM practice_answers ORDER BY rowid').all(),
  };
}

function libraryRows(database: DatabaseSync) {
  return {
    masters: database.prepare('SELECT * FROM master_resumes ORDER BY id').all(),
    files: database.prepare('SELECT * FROM master_resume_files ORDER BY master_id').all(),
    links: database.prepare('SELECT * FROM application_master_resumes ORDER BY application_id').all(),
  };
}


function applicationPaths(directory: string) {
  const paths = { userData: directory, sessionData: directory };
  return {
    paths,
    getPath: (name: keyof typeof paths) => paths[name],
    setPath: (name: keyof typeof paths, value: string) => { paths[name] = value; },
  };
}

interface Fixture {
  database: DatabaseSync;
  profile: DemoProfile;
  normalPath: string;
  normalBytes: Buffer;
}

function withFixture(run: (fixture: Fixture) => void): void {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-demo-'));
  let database: DatabaseSync | undefined;
  try {
    const normalPath = path.join(directory, 'applications.sqlite');
    database = openDatabase(normalPath);
    const applications = new ApplicationService(new SqliteApplicationRepository(database), new SqliteActivityRepository(database));
    applications.create({ ...emptyApplication(), position: 'Private role', company: 'Private company' });
    database.prepare('INSERT INTO base_cv VALUES(?,?,?)').run('default', JSON.stringify({ content: 'Private master resume', notes: 'Private notes' }), clock().toISOString());
    database.close();
    database = undefined;
    const normalBytes = readFileSync(normalPath);
    const application = applicationPaths(directory);
    const profile = configureDemoProfile(application);
    assert.equal(application.paths.userData, profile.directory);
    assert.equal(application.paths.sessionData, path.join(profile.directory, 'session'));
    database = openDatabase(profile.databasePath);
    run({ database, profile, normalPath, normalBytes });
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

function activity(database: DatabaseSync): ActivityService {
  return new ActivityService(new SqliteApplicationRepository(database), new SqliteActivityRepository(database));
}

test('demo and reset require explicit development-only flags', () => {
  assert.deepEqual(readDemoOptions([], false), { enabled: false, reset: false, error: null });
  assert.deepEqual(readDemoOptions(['--demo'], false), { enabled: true, reset: false, error: null });
  assert.deepEqual(readDemoOptions(['--demo', '--reset-demo'], false), { enabled: true, reset: true, error: null });
  assert.equal(readDemoOptions(['--reset-demo'], false).enabled, false);
  assert.ok(readDemoOptions(['--reset-demo'], false).error);
  assert.equal(readDemoOptions(['--demo', '--reset-demo'], true).reset, false);
  assert.ok(readDemoOptions(['--demo'], true).error);
});

test('demo seeding is isolated, validated, and idempotent', () => {
  withFixture(({ database, profile, normalPath, normalBytes }) => {
    initializeDemoData(database, profile, { reset: false, now: clock });
    const snapshot = activity(database).dashboard();
    assert.equal(snapshot.applications.length, 13);
    assert.equal(snapshot.interviews.length, 3);
    assert.equal(snapshot.entries.length, 18);
    assert.ok(snapshot.applications.every((record) => record.company.startsWith('[Demo]')));
    assert.deepEqual(new Set(snapshot.applications.map((record) => record.status)), new Set(['Backlog', 'Resume', 'Interview', 'Offer', 'Rejected', 'Discard']));
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM application_events').get()?.count, 34);
    initializeDemoData(database, profile, { reset: false, now: () => new Date('2027-01-01T00:00:00.000Z') });
    assert.deepEqual(activity(database).dashboard(), snapshot);
    assert.deepEqual(readFileSync(normalPath), normalBytes);
  });
});

test('reset replaces only demo data and cascades demo resume drafts', () => {
  withFixture(({ database, profile, normalPath, normalBytes }) => {
    initializeDemoData(database, profile, { reset: false, now: clock });
    const old = activity(database).dashboard().applications[0]!;
    saveResumeProgress(database, old.id, { master: 'Passed', fit: 'Failed' });
    addLibraryFixture(database, old.id);
    addInterviewFixture(database, old.id);
    saveResumeFile(database, { slot: 'master' }, 'master.pdf', Buffer.from('%PDF-1.7'));
    saveResumeFile(database, { slot: 'tailored', applicationId: old.id }, 'tailored.pdf', Buffer.from('%PDF-1.7'));
    database.prepare('INSERT INTO base_cv VALUES(?,?,?)').run('default', JSON.stringify({ content: 'Demo resume', notes: '' }), clock().toISOString());
    database.prepare('INSERT INTO cv_drafts VALUES(?,?,?,?)').run(old.id, JSON.stringify({ title: 'Demo draft', content: 'Demo', targetRole: '', language: 'English', notes: '' }), old.createdAt, old.updatedAt);
    initializeDemoData(database, profile, { reset: true, now: clock });
    assert.equal(activity(database).dashboard().applications.length, 13);
    assert.equal(new SqliteApplicationRepository(database).findById(old.id), null);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM base_cv').get()?.count, 0);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM cv_drafts').get()?.count, 0);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM resume_files').get()?.count, 0);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM resume_progress').get()?.count, 0);
    assert.deepEqual(libraryRows(database), { masters: [], files: [], links: [] });
    assert.deepEqual(interviewRows(database), { progress: [], notes: [], questions: [], answers: [] });
    assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
    assert.deepEqual(readFileSync(normalPath), normalBytes);
  });
});

test('a failed reset restores previous demo records and metadata atomically', () => {
  withFixture(({ database, profile }) => {
    initializeDemoData(database, profile, { reset: false, now: clock });
    const before = activity(database).dashboard();
    database.prepare('INSERT INTO base_cv VALUES(?,?,?)').run('default', JSON.stringify({ content: 'Keep demo master text', notes: '' }), clock().toISOString());
    saveResumeFile(database, { slot: 'master' }, 'master.pdf', Buffer.from('%PDF-1.7'));
    saveResumeFile(database, { slot: 'tailored', applicationId: before.applications[0]!.id }, 'tailored.pdf', Buffer.from('%PDF-1.7'));
    saveResumeProgress(database, before.applications[0]!.id, { tailored: 'In progress', apply: 'Failed' });
    addLibraryFixture(database, before.applications[0]!.id);
    addInterviewFixture(database, before.applications[0]!.id);
    const interviewBefore = interviewRows(database);
    const libraryBefore = libraryRows(database);
    const progressBefore = database.prepare('SELECT * FROM resume_progress ORDER BY application_id').all();
    const filesBefore = database.prepare('SELECT * FROM resume_files ORDER BY id').all();
    const masterBefore = database.prepare('SELECT * FROM base_cv').all();
    database.exec("CREATE TRIGGER reject_demo_events BEFORE INSERT ON application_events BEGIN SELECT RAISE(ABORT, 'simulated failure'); END");
    assert.throws(() => initializeDemoData(database, profile, { reset: true, now: clock }));
    assert.deepEqual(activity(database).dashboard(), before);
    assert.deepEqual(libraryRows(database), libraryBefore);
    assert.deepEqual(interviewRows(database), interviewBefore);
    assert.deepEqual(database.prepare('SELECT * FROM resume_files ORDER BY id').all(), filesBefore);
    assert.deepEqual(database.prepare('SELECT * FROM resume_progress ORDER BY application_id').all(), progressBefore);
    assert.deepEqual(database.prepare('SELECT * FROM base_cv').all(), masterBefore);
    assert.equal(database.prepare('SELECT value FROM demo_metadata WHERE key=?').get('seed-version')?.value, '1');
  });
});

test('demo helpers refuse a normal database connection', () => {
  withFixture(({ profile, normalPath, normalBytes }) => {
    const normal = openDatabase(normalPath);
    try {
      assert.throws(() => initializeDemoData(normal, profile, { reset: true, now: clock }));
      assert.equal(normal.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE name='demo_metadata'").get()?.count, 0);
      assert.equal(new SqliteApplicationRepository(normal).list().length, 1);
    } finally { normal.close(); }
    assert.deepEqual(readFileSync(normalPath), normalBytes);
  });
});

test('an existing unmarked demo database is not adopted or reset', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-unmarked-'));
  try {
    const demoDirectory = path.join(directory, 'demo-profile-v1');
    mkdirSync(demoDirectory);
    const databasePath = path.join(demoDirectory, 'applications.sqlite');
    writeFileSync(databasePath, 'Do not modify');
    assert.throws(() => configureDemoProfile(applicationPaths(directory)));
    assert.equal(readFileSync(databasePath, 'utf8'), 'Do not modify');
    assert.equal(existsSync(path.join(demoDirectory, 'demo-profile.marker')), false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('dangling database links are refused before SQLite opens them', { skip: process.platform === 'win32' }, () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-demo-link-'));
  try {
    const profile = configureDemoProfile(applicationPaths(directory));
    symlinkSync(profile.productionDatabasePath, profile.databasePath);
    assert.throws(() => configureDemoProfile(applicationPaths(directory)));
    assert.equal(existsSync(profile.productionDatabasePath), false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('the demo banner is persistent in demo mode and absent in normal mode', () => {
  assert.equal(renderToStaticMarkup(<DemoBanner enabled={false} />), '');
  const markup = renderToStaticMarkup(<DemoBanner enabled />);
  assert.ok(markup.includes('Demo data'));
  assert.ok(markup.includes('Isolated from your real applications'));
  assert.equal(markup.includes('<button'), false);
});

test('hard-linked SQLite sidecars are rejected before opening or resetting a demo database', () => {
  withFixture(({ profile, normalPath, normalBytes }) => {
    const sidecar = profile.databasePath + '-journal';
    linkSync(normalPath, sidecar);
    try {
      assert.throws(() => configureDemoProfile(applicationPaths(path.dirname(normalPath))));
      assert.deepEqual(readFileSync(normalPath), normalBytes);
    } finally { rmSync(sidecar); }
  });
});

test('non-file SQLite sidecars are rejected', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-demo-sidecar-'));
  try {
    const profile = configureDemoProfile(applicationPaths(directory));
    mkdirSync(profile.databasePath + '-wal');
    assert.throws(() => configureDemoProfile(applicationPaths(directory)));
    assert.equal(existsSync(profile.databasePath), false);
  } finally { rmSync(directory, { recursive: true, force: true }); }
});

test('unseeded Interview data requires explicit demo reset before fictional examples are added', () => {
  withFixture(({ database, profile }) => {
    const now = clock().toISOString();
    database.prepare('INSERT INTO personal_questions VALUES(?,?,?,?,?)').run('fictional-unseeded-question', 'HR', 'Keep this fictional question', now, now);
    assert.throws(() => initializeDemoData(database, profile, { reset: false, now: clock }), /Unrecognized demo data/);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM applications').get()?.count, 0);
    assert.equal(database.prepare('SELECT prompt FROM personal_questions').get()?.prompt, 'Keep this fictional question');
    initializeDemoData(database, profile, { reset: true, now: clock });
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM applications').get()?.count, 13);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM personal_questions').get()?.count, 0);
  });
});


test('startup diagnostics identify the actual stage and preserve actionable error details', () => {
  const error = Object.assign(new Error('database is locked'), { code: 'ERR_SQLITE_ERROR' });
  const message = describeStartupFailure(error, 'database', true, 'not-requested');
  assert.match(message, /opening or migrating the local database/);
  assert.match(message, /database is locked/);
  assert.match(message, /ERR_SQLITE_ERROR/);
  assert.match(message, /No Demo reset was requested/);
  assert.doesNotMatch(message, /reset completed/);
});

test('startup diagnostics distinguish unconfirmed and completed Demo resets', () => {
  assert.match(describeStartupFailure(new Error('seed failed'), 'demo-seed', true, 'pending'), /outcome is not confirmed/);
  assert.match(describeStartupFailure(new Error('window failed'), 'window', true, 'completed'), /reset completed/);
  assert.match(describeStartupFailure(new Error('screen failed'), 'renderer', false, 'not-requested'), /No database reset was performed/);
  assert.match(describeStartupFailure(null, 'services', true, 'not-requested'), /unexpected startup error/);
  assert.ok(describeStartupFailure(new Error('x'.repeat(10000)), 'services', true, 'not-requested').length < 1600);
});
