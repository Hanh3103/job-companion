import { restorePreRelationalJournal } from './helpers/preRelationalJournal';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase, currentDatabaseVersion } from '../src/main/infrastructure/database/openDatabase';
import { migrateJournal } from '../src/main/infrastructure/database/journalMigration';
import { JournalRepository, JournalError, JournalWriteError } from '../src/main/features/journal/journalRepository';
import { JournalService } from '../src/main/features/journal/journalService';
import { journalSources } from '../src/main/features/journal/journalSources';
import { addJournalDays, journalMonday } from '../src/shared/contracts/journalCalendar';
import { dayInputSchema, savedDayInputSchema, reviewInputSchema, weekInputSchema, type DayInput, type ReviewInput } from '../src/shared/contracts/journal';
import { createLegacyBaseCvTable } from './helpers/legacyBaseCv';

const notes = { beyondRole: '', feedback: '', problemSolved: '', learned: '', nextFocus: '' };
function day(date: string): DayInput {
  return { date, done: 'Delivered a fictional improvement — Tiếng Việt', position: null, promotionPoint: false, proof: '', blocker: '' };
}
function review(from = '2026-01-01', to = '2026-12-31'): ReviewInput {
  return { from, to, currentRole: 'Engineer', targetRole: '', achievements: [],
    reflections: { previousGoals: '', nextResponsibilities: '', feedback: '', improving: '', nextGoals: '' },
    talking: { open: '', evidence: '', ask: '', ifNotYet: '', close: '' } };
}
function addTestPosition(service: JournalService): void {
  const plan = service.previewPosition({ input: { title: 'Test role', start: '2026-01-01', targetRole: '' }, closeId: null, expectedRevision: service.repository.positions().revision });
  service.confirmPosition({ token: plan.token, operationId: randomUUID() });
}
function fixture(run: (repository: JournalRepository, service: JournalService) => void, withPosition = true): void {
  const db = openDatabase(':memory:');
  const repository = new JournalRepository(db, () => '2026-12-29T12:00:00.000Z');
  try {
    const service = new JournalService(repository);
    if (withPosition) addTestPosition(service);
    run(repository, service);
  } finally { db.close(); }
}

test('journal calendar preserves civil dates across DST, weekends, leap days, and years', () => {
  assert.equal(journalMonday('2027-01-03'), '2026-12-28');
  assert.equal(addJournalDays('2026-03-29', 1), '2026-03-30');
  assert.equal(addJournalDays('2024-02-28', 1), '2024-02-29');
  assert.equal(addJournalDays('9998-12-31', 3), '9999-01-03');
  assert.equal(dayInputSchema.safeParse(day('2026-02-30')).success, false);
  assert.equal(dayInputSchema.safeParse({ ...day('2026-12-28'), done: '   ' }).success, false);
  assert.equal(savedDayInputSchema.safeParse({ ...day('2026-12-28'), done: '', promotionPoint: true }).success, true);
  assert.equal(savedDayInputSchema.safeParse({ ...day('2026-12-28'), done: '', promotionPoint: false }).success, false);
});

test('weekly source counts ignore promotion-only markers for unwritten days', () => fixture((repository, service) => {
  service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: { ...day('2026-12-22'), done: '', promotionPoint: true } });
  assert.equal(journalSources(repository, { kind: 'week', monday: '2026-12-21' }).records, 0);
  service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: day('2026-12-23') });
  assert.equal(journalSources(repository, { kind: 'week', monday: '2026-12-21' }).records, 1);
}));

test('weekly snapshots have no row cap', () => fixture((repository, service) => {
  const snapshots = Array.from({ length: 6 }, (_, index) => ({
    id: null, date: '2026-12-23', position: null, action: 'Fictional snapshot ' + (index + 1), impact: '', proof: '', starred: index === 0,
  }));
  const input = weekInputSchema.parse({ monday: '2026-12-21', position: null, notes, results: snapshots });
  const saved = service.saveWeek({ operationId: randomUUID(), expectedRevision: 0, input });
  assert.equal(saved.revision, 1);
  assert.equal((repository.get('week', '2026-12-21')?.input as typeof input).results.length, 6);
}));

test('daily receipts replay without rewriting; tombstones fence stale saves and retain no text', () => fixture((repository, service) => {
  const request = { operationId: randomUUID(), expectedRevision: 0, input: day('2026-12-28') };
  const first = service.saveDay(request);
  assert.deepEqual(service.saveDay(request), first);
  assert.equal(repository.operation(request.operationId).status, 'committed');
  const deleted = service.deleteDay({ operationId: randomUUID(), expectedRevision: first.revision, date: first.key });
  assert.equal(deleted.revision, 2);
  assert.equal(repository.get('day', first.key)?.input, null);
  assert.throws(() => service.saveDay({ ...request, operationId: randomUUID() }), error => error instanceof JournalError && error.code === 'CONFLICT');
  assert.equal(repository.database.prepare('SELECT data FROM journal_records WHERE kind=?').get('day')?.data, null);
  const rewritten = service.saveDay({ ...request, operationId: randomUUID(), expectedRevision: 2 });
  assert.equal(rewritten.revision, 3);
  assert.equal(repository.operation(randomUUID()).status, 'absent');
}));

test('a failed write is a known rollback with no receipt and no partial record', () => fixture((repository, service) => {
  repository.database.exec("CREATE TRIGGER reject_journal BEFORE INSERT ON journal_records BEGIN SELECT RAISE(ABORT,'fictional failure'); END");
  const operationId = randomUUID();
  assert.throws(() => service.saveDay({ operationId, expectedRevision: 0, input: day('2026-12-28') }), error => error instanceof JournalWriteError && error.code === 'ROLLED_BACK');
  assert.equal(repository.operation(operationId).status, 'absent');
  assert.equal(repository.get('day', '2026-12-28'), null);
}));

test('positions close only the selected predecessor atomically and retain audit timestamps', () => fixture((repository, service) => {
  const firstPlan = service.previewPosition({ input: { title: 'Engineer', start: '2026-01-01', targetRole: '' }, closeId: null, expectedRevision: 0 });
  const first = service.confirmPosition({ operationId: randomUUID(), token: firstPlan.token });
  const secondPlan = service.previewPosition({ input: { title: 'Senior Engineer', start: '2026-07-01', targetRole: '' }, closeId: first.key, expectedRevision: 1 });
  service.confirmPosition({ operationId: randomUUID(), token: secondPlan.token });
  const positions = repository.positions();
  assert.equal(positions.revision, 2);
  assert.equal(positions.positions[0].end, '2026-06-30');
  assert.equal(positions.positions[0].createdAt, '2026-12-29T12:00:00.000Z');
  assert.equal(positions.positions[1].updatedAt, '2026-12-29T12:00:00.000Z');
  assert.throws(() => service.confirmPosition({ operationId: randomUUID(), token: secondPlan.token }));
}, false));
test('history excludes the edited review and skips weekend days before pagination', () => fixture((repository, service) => {
  service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: day('2026-12-25') });
  service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: day('2026-12-26') });
  const history = repository.list({ kind: 'day', before: '2026-12-28', offset: 0, purpose: 'history' });
  assert.deepEqual(history.records.map(item => item.key), ['2026-12-25']);
  const first = service.saveReview({ operationId: randomUUID(), expectedRevision: 0, key: null, input: review() });
  assert.equal(repository.list({ kind: 'review', before: '2027-02-01', excludeKey: first.key, purpose: 'history', offset: 0 }).records.length, 0);
  const second = service.saveReview({ operationId: randomUUID(), expectedRevision: 0, key: null, input: review() });
  assert.notEqual(first.key, second.key);
}));

test('caps include hidden achievements; source counts use live evidence-date attribution, not drafts or recap roles', () => fixture((repository, service) => {
  const monday = '2026-12-21';
  const input = weekInputSchema.parse({ monday, position: null, notes, results: [{ id: null, date: '2026-12-27', position: null, action: 'Fictional action', impact: '', proof: '', starred: true }] });
  assert.equal(journalSources(repository, { kind: 'review', from: '2026-12-27', to: '2026-12-27', filter: 'all' }).items, 0);
  service.saveWeek({ operationId: randomUUID(), expectedRevision: 0, input });
  const counts = journalSources(repository, { kind: 'review', from: '2026-12-27', to: '2026-12-27', filter: repository.positions().positions[0].id });
  assert.equal(counts.records, 1);
  assert.equal(counts.items, 1);
  assert.equal(counts.revisions[0].date, '2026-12-27');
  const achievement = { id: null, date: '2026-12-27', position: null, achievement: 'Fictional result', impact: '', skill: '' };
  assert.equal(reviewInputSchema.safeParse({ ...review(), achievements: Array.from({ length: 101 }, () => achievement) }).success, false);
}));

test('saved achievement provenance survives persistence and stays bounded', () => fixture((repository, service) => {
  const achievement = {
    id: null, date: '2026-12-27', position: null, achievement: 'Fictional result',
    impact: 'Fictional impact', skill: '', source: 'Starred week 2026-12-21',
  };
  assert.equal(reviewInputSchema.safeParse({ ...review(), achievements: [achievement] }).success, true);
  assert.equal(reviewInputSchema.safeParse({ ...review(), achievements: [{ ...achievement, source: 'x'.repeat(201) }] }).success, false);
  const saved = service.saveReview({ operationId: randomUUID(), expectedRevision: 0, key: null, input: { ...review(), achievements: [achievement] } });
  const stored = repository.get('review', saved.key)?.input as ReviewInput;
  assert.equal(stored.achievements[0].source, achievement.source);
  assert.equal(stored.achievements[0].achievement, achievement.achievement);
}));

test('journal survives restart and stays isolated between profile databases', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'journal-fixture-'));
  let first: DatabaseSync | undefined;
  let second: DatabaseSync | undefined;
  try {
    const filename = path.join(directory, 'first.sqlite');
    first = openDatabase(filename);
    const service = new JournalService(new JournalRepository(first));
    addTestPosition(service);
    service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: day('2026-12-28') });
    first.close(); first = undefined;
    first = openDatabase(filename);
    assert.equal((new JournalRepository(first).get('day', '2026-12-28')?.input as DayInput).done, day('2026-12-28').done);
    second = openDatabase(path.join(directory, 'second.sqlite'));
    assert.equal(new JournalRepository(second).get('day', '2026-12-28'), null);
  } finally { first?.close(); second?.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('v8 upgrades add empty journal storage without changing application rows', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'journal-upgrade-'));
  const filename = path.join(directory, 'fixture.sqlite');
  let db: DatabaseSync | undefined;
  try {
    db = openDatabase(filename);
    db.prepare('INSERT INTO applications VALUES(?,?,?,?)').run('fictional', '{}', 'original-created', 'original-updated');
    createLegacyBaseCvTable(db);
    restorePreRelationalJournal(db);
    db.exec('DROP TABLE journal_operations; DROP TABLE journal_timeline; DROP TABLE journal_positions; DROP TABLE journal_records; PRAGMA user_version=8;');
    db.close(); db = undefined;
    db = openDatabase(filename);
    assert.equal(db.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    assert.equal(db.prepare('SELECT updated_at FROM applications').get()?.updated_at, 'original-updated');
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM journal_records').get()?.count, 0);
  } finally { db?.close(); rmSync(directory, { recursive: true, force: true }); }
});

function v9JournalRows(database: DatabaseSync) {
  return {
    applications: database.prepare('SELECT * FROM applications ORDER BY id').all(),
    records: database.prepare('SELECT * FROM journal_records ORDER BY kind,record_key').all(),
    positions: database.prepare('SELECT id,data FROM journal_positions ORDER BY id').all(),
    timeline: database.prepare('SELECT * FROM journal_timeline ORDER BY id').all(),
    operations: database.prepare('SELECT * FROM journal_operations ORDER BY operation_id').all(),
  };
}

function seedV9Journal(filename: string) {
  const database = openDatabase(filename);
  try {
    // Keep the earlier application schemas, but rebuild the journal with the actual v9 DDL.
    createLegacyBaseCvTable(database);
    restorePreRelationalJournal(database);
    database.exec('BEGIN IMMEDIATE; DROP TABLE journal_operations; DROP TABLE journal_timeline; DROP TABLE journal_positions; DROP TABLE journal_records;');
    migrateJournal(database);
    database.exec('PRAGMA user_version=9;');

    const position = { id: randomUUID(), title: 'Engineer', start: '2026-01-01', end: '2026-12-31', targetRole: '' };
    const input = { ...day('2026-12-28'), position: { id: position.id, title: position.title } };
    const request = { operationId: randomUUID(), expectedRevision: 0, input };
    const receipt = { kind: 'day', key: input.date, revision: 1 };
    const fingerprint = createHash('sha256').update(JSON.stringify(request)).digest('hex');
    const createdAt = '2026-12-28T12:00:00.000Z';
    const updatedAt = '2026-12-29T12:00:00.000Z';
    database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run('legacy-application', '{}', createdAt, updatedAt);
    database.prepare('INSERT INTO journal_positions(id,data) VALUES(?,?)').run(position.id, JSON.stringify(position));
    database.exec('UPDATE journal_timeline SET revision=2 WHERE id=1');
    const insertRecord = database.prepare('INSERT INTO journal_records VALUES(?,?,?,?,?,?)');
    insertRecord.run('day', input.date, JSON.stringify(input), 1, createdAt, createdAt);
    insertRecord.run('day', '2026-12-27', null, 3, createdAt, updatedAt);
    insertRecord.run('review', randomUUID(), JSON.stringify(review()), 2, createdAt, updatedAt);
    database.prepare('INSERT INTO journal_operations VALUES(?,?,?)').run(request.operationId, fingerprint, JSON.stringify(receipt));
    database.exec('COMMIT');
    return { rows: v9JournalRows(database), position, request, receipt };
  } finally { database.close(); }
}

test('v9 journal upgrades to v10 without rewriting saved data or receipts', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'journal-v9-upgrade-'));
  const filename = path.join(directory, 'fixture.sqlite');
  let database: DatabaseSync | undefined;
  try {
    const before = seedV9Journal(filename);
    database = openDatabase(filename);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    assert.deepEqual(v9JournalRows(database), before.rows);
    assert.equal(database.prepare("SELECT tbl_name FROM sqlite_schema WHERE type='index' AND name='journal_reviews_by_end'").get()?.tbl_name, 'journal_records');

    const repository = new JournalRepository(database);
    const timeline = repository.positions();
    assert.equal(timeline.revision, 2);
    assert.equal(timeline.positions.length, 1);
    const { createdAt, updatedAt, ...position } = timeline.positions[0];
    assert.deepEqual(position, before.position);
    assert.equal(new Date(createdAt).toISOString(), createdAt);
    assert.equal(updatedAt, createdAt);
    assert.deepEqual(new JournalService(repository).saveDay(before.request), before.receipt);
    assert.deepEqual(v9JournalRows(database), before.rows);

    database.close(); database = undefined;
    database = openDatabase(filename);
    assert.deepEqual(new JournalRepository(database).positions(), timeline);
    assert.deepEqual(v9JournalRows(database), before.rows);
  } finally { database?.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('a late v10 audit migration failure rolls back both audit columns and preserves v9 data', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'journal-v9-rollback-'));
  const filename = path.join(directory, 'fixture.sqlite');
  let database: DatabaseSync | undefined;
  try {
    const before = seedV9Journal(filename);
    database = new DatabaseSync(filename);
    // Collide with the last v10 DDL statement, after both ALTERs and the position backfill.
    database.exec('CREATE INDEX journal_reviews_by_end ON journal_records(record_key)');
    const collidingIndex = database.prepare("SELECT sql FROM sqlite_schema WHERE name='journal_reviews_by_end'").get()?.sql;
    database.close(); database = undefined;

    assert.throws(() => openDatabase(filename).close(), /journal_reviews_by_end.*already exists/i);
    database = new DatabaseSync(filename);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 9);
    assert.deepEqual(database.prepare('PRAGMA table_info(journal_positions)').all().map(column => column.name), ['id', 'data']);
    assert.equal(database.prepare("SELECT sql FROM sqlite_schema WHERE name='journal_reviews_by_end'").get()?.sql, collidingIndex);
    assert.deepEqual(v9JournalRows(database), before.rows);

    database.exec('DROP INDEX journal_reviews_by_end');
    database.close(); database = undefined;
    database = openDatabase(filename);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    assert.deepEqual(v9JournalRows(database), before.rows);
  } finally { database?.close(); rmSync(directory, { recursive: true, force: true }); }
});


test('adjusting a saved position preserves record attribution and fences stale timeline edits', () => fixture((repository, service) => {
  const plan = service.previewPosition({ input: { title: 'Engineer', start: '2026-01-01', targetRole: 'Senior Engineer' }, closeId: null, expectedRevision: 0 });
  const created = service.confirmPosition({ token: plan.token, operationId: randomUUID() });
  const entry = service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: { ...day('2026-12-28'), position: { id: created.key, title: 'Engineer' } } });
  const before = repository.get('day', entry.key);
  const createdAt = repository.positions().positions[0].createdAt;
  const request = { operationId: randomUUID(), expectedRevision: 1, id: created.key,
    input: { title: 'Senior Engineer', start: '2026-02-01', end: '2026-12-01', targetRole: 'Staff Engineer' } };
  const updated = service.updatePosition(request);
  assert.equal(updated.revision, 2);
  assert.deepEqual(service.updatePosition(request), updated);
  assert.equal(repository.positions().positions[0].title, 'Senior Engineer');
  assert.equal(repository.positions().positions[0].createdAt, createdAt);
  assert.deepEqual(repository.get('day', entry.key), before);
  assert.throws(() => service.updatePosition({ ...request, operationId: randomUUID() }), error => error instanceof JournalError && error.code === 'CONFLICT');
  assert.equal(repository.positions().revision, 2);
}, false));

test('v9 without any journal tables adds the full journal atomically without resetting existing data', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'journal-v9-no-feature-'));
  const filename = path.join(directory, 'fixture.sqlite');
  let database: DatabaseSync | undefined;
  try {
    database = openDatabase(filename);
    database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run('keep-application', '{}', 'original-created', 'original-updated');
    database.exec("CREATE TABLE demo_metadata(key TEXT PRIMARY KEY NOT NULL,value TEXT NOT NULL); INSERT INTO demo_metadata VALUES('seed-version','1');");
    createLegacyBaseCvTable(database);
    restorePreRelationalJournal(database);
    database.exec('DROP TABLE journal_operations; DROP TABLE journal_timeline; DROP TABLE journal_positions; DROP TABLE journal_records; PRAGMA user_version=9;');
    const applications = database.prepare('SELECT * FROM applications').all();
    const metadata = database.prepare('SELECT * FROM demo_metadata').all();
    database.close(); database = undefined;
    database = openDatabase(filename);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    assert.deepEqual(database.prepare('SELECT * FROM applications').all(), applications);
    assert.deepEqual(database.prepare('SELECT * FROM demo_metadata').all(), metadata);
    assert.deepEqual(new JournalRepository(database).positions(), { revision: 0, positions: [] });
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM journal_records').get()?.count, 0);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM journal_operations').get()?.count, 0);
    database.close(); database = undefined;
    database = openDatabase(filename);
    assert.deepEqual(database.prepare('SELECT * FROM applications').all(), applications);
    assert.deepEqual(database.prepare('SELECT * FROM demo_metadata').all(), metadata);
    assert.deepEqual(new JournalRepository(database).positions(), { revision: 0, positions: [] });
  } finally { database?.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('v9 with a partial journal fails closed instead of recreating missing tables', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'journal-v9-partial-'));
  const filename = path.join(directory, 'fixture.sqlite');
  let database: DatabaseSync | undefined;
  try {
    database = openDatabase(filename);
    const service = new JournalService(new JournalRepository(database));
    addTestPosition(service);
    service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: day('2026-12-28') });
    const records = database.prepare('SELECT * FROM journal_records').all();
    createLegacyBaseCvTable(database);
    restorePreRelationalJournal(database);
    database.exec('DROP TABLE journal_positions; PRAGMA user_version=9;');
    database.close(); database = undefined;
    assert.throws(() => openDatabase(filename).close(), /Incomplete journal schema/);
    database = new DatabaseSync(filename);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 9);
    assert.deepEqual(database.prepare('SELECT * FROM journal_records').all(), records);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name='journal_positions'").get()?.count, 0);
  } finally { database?.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('failed initialization of a journal-less v9 database rolls back the whole feature migration', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'journal-v9-feature-rollback-'));
  const filename = path.join(directory, 'fixture.sqlite');
  let database: DatabaseSync | undefined;
  try {
    database = openDatabase(filename);
    database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run('keep-application', '{}', 'created', 'updated');
    createLegacyBaseCvTable(database);
    restorePreRelationalJournal(database);
    database.exec('DROP TABLE journal_operations; DROP TABLE journal_timeline; DROP TABLE journal_positions; DROP TABLE journal_records; PRAGMA user_version=9;');
    database.exec('CREATE INDEX journal_records_by_date ON applications(created_at)');
    const applications = database.prepare('SELECT * FROM applications').all();
    database.close(); database = undefined;
    assert.throws(() => openDatabase(filename).close(), /journal_records_by_date.*already exists/i);
    database = new DatabaseSync(filename);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 9);
    assert.deepEqual(database.prepare('SELECT * FROM applications').all(), applications);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name IN ('journal_records','journal_positions','journal_timeline','journal_operations')").get()?.count, 0);
    database.exec('DROP INDEX journal_records_by_date');
    database.close(); database = undefined;
    database = openDatabase(filename);
    assert.deepEqual(new JournalRepository(database).positions(), { revision: 0, positions: [] });
  } finally { database?.close(); rmSync(directory, { recursive: true, force: true }); }
});
