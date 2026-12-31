import { reconcileJournalItem } from '../src/renderer/features/journal/models/journalDrafts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDatabase, currentDatabaseVersion } from '../src/main/infrastructure/database/openDatabase';
import { JournalRepository } from '../src/main/features/journal/journalRepository';
import { JournalService } from '../src/main/features/journal/journalService';
import { journalSources } from '../src/main/features/journal/journalSources';
import { restorePreRelationalJournal } from './helpers/preRelationalJournal';
import type { DayInput, WeekInput, ReviewInput } from '../src/shared/contracts/journal';

const timestamp = '2026-12-29T12:00:00.000Z';
const notes = { beyondRole: '', feedback: '', problemSolved: '', learned: '', nextFocus: 'Keep the original focus' };
const reflections = { previousGoals: '', nextResponsibilities: '', feedback: '', improving: '', nextGoals: '' };
const talking = { open: '', evidence: '', ask: '', ifNotYet: '', close: '' };
function withFile(run: (filename: string) => void): void {
  const directory = mkdtempSync(path.join(tmpdir(), 'journal-relations-'));
  try { run(path.join(directory, 'fictional.sqlite')); } finally { rmSync(directory, { recursive: true, force: true }); }
}
function v11(filename: string): DatabaseSync {
  const database = openDatabase(filename);
  restorePreRelationalJournal(database);
  database.exec('PRAGMA user_version=11');
  return database;
}
function position(database: DatabaseSync, title = 'Engineer'): { id: string; title: string } {
  const id = randomUUID();
  database.prepare('INSERT INTO journal_positions(id,data,created_at,updated_at) VALUES(?,?,?,?)')
    .run(id, JSON.stringify({ id, title, start: '2026-01-01', end: null, targetRole: '' }), timestamp, timestamp);
  return { id, title };
}
function legacy(database: DatabaseSync, kind: string, key: string, input: unknown, revision = 7): void {
  database.prepare('INSERT INTO journal_records VALUES(?,?,?,?,?,?)').run(kind, key, input === null ? null : JSON.stringify(input), revision, timestamp, timestamp);
}

test('v11 backfill preserves legacy payloads, mixed ownership, missing positions, nested IDs, hidden evidence and receipts', () => withFile(filename => {
  let database = v11(filename);
  const savedPosition = position(database);
  const missingPosition = { id: randomUUID(), title: 'Historical position' };
  const resultId = randomUUID();
  const day: DayInput = { date: '2026-12-28', position: savedPosition, done: 'Original daily note', proof: 'Original proof', blocker: '', promotionPoint: true };
  const week: WeekInput = { monday: '2026-12-28', position: savedPosition, notes, results: [
    { id: resultId, date: '2026-12-28', position: null, action: 'First legacy item', impact: '', proof: '', starred: true },
    { id: resultId, date: '2026-12-29', position: missingPosition, action: 'Duplicate legacy public ID', impact: '', proof: '', starred: true },
    { id: null, date: '2026-12-30', position: savedPosition, action: 'Null legacy public ID', impact: '', proof: '', starred: false },
  ] };
  const reviewId = randomUUID();
  const review: ReviewInput = { from: '2026-01-01', to: '2026-12-31', currentRole: 'Independent saved role', targetRole: '',
    reflections: { ...reflections, feedback: 'Review-wide text must not be assigned automatically' }, talking,
    achievements: [{ id: null, date: '2025-12-29', position: missingPosition, achievement: 'Outside current review window', impact: '', skill: '' }] };
  legacy(database, 'day', day.date, day);
  legacy(database, 'day', '2026-12-27', null, 3);
  legacy(database, 'week', week.monday, week);
  legacy(database, 'review', reviewId, review);
  const operationId = randomUUID();
  const request = { operationId, expectedRevision: 0, input: day };
  const receipt = { kind: 'day', key: day.date, revision: 1 };
  database.prepare('INSERT INTO journal_operations VALUES(?,?,?)').run(operationId, createHash('sha256').update(JSON.stringify(request)).digest('hex'), JSON.stringify(receipt));
  const recordsBefore = database.prepare('SELECT * FROM journal_records ORDER BY kind,record_key').all();
  const operationsBefore = database.prepare('SELECT * FROM journal_operations').all();
  database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run('preserved-application', '{}', timestamp, timestamp);
  database.close();
  database = openDatabase(filename);
  try {
    const repository = new JournalRepository(database);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
    assert.deepEqual(database.prepare('SELECT * FROM journal_records ORDER BY kind,record_key').all(), recordsBefore);
    assert.deepEqual(database.prepare('SELECT * FROM journal_operations').all(), operationsBefore);
    assert.deepEqual(repository.get('day', day.date)?.input, day);
    const migratedWeek = repository.get('week', week.monday)?.input as WeekInput;
    const migratedReview = repository.get('review', reviewId)?.input as ReviewInput;
    assert.deepEqual({ ...migratedWeek, results: migratedWeek.results.map(({ storageKey: _key, ...item }) => item) }, week);
    assert.deepEqual({ ...migratedReview, achievements: migratedReview.achievements.map(({ storageKey: _key, ...item }) => item) }, review);
    assert.equal(new Set(migratedWeek.results.map(item => item.storageKey)).size, 3);
    const service = new JournalService(repository);
    service.saveWeek({ operationId: randomUUID(), expectedRevision: 7, input: { ...migratedWeek, notes: { ...notes, nextFocus: 'Updated focus' } } });
    service.saveReview({ operationId: randomUUID(), expectedRevision: 7, key: reviewId, input: { ...migratedReview, reflections: { ...migratedReview.reflections, nextGoals: 'Updated global goal' } } });
    const editedWeek = repository.get('week', week.monday)?.input as WeekInput;
    assert.deepEqual(editedWeek.results, migratedWeek.results);
    assert.deepEqual((repository.get('review', reviewId)?.input as ReviewInput).achievements, migratedReview.achievements);
    assert.equal(repository.get('day', '2026-12-27')?.revision, 3);
    assert.equal(repository.get('day', '2026-12-27')?.input, null);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM journal_notes').get()?.count, 6);
    assert.equal(database.prepare('SELECT is_historical FROM journal_positions WHERE id=?').get(missingPosition.id)?.is_historical, 1);
    assert.equal(database.prepare('SELECT start_date FROM journal_positions WHERE id=?').get(missingPosition.id)?.start_date, null);
    assert.equal(repository.positions().positions.some(item => item.id === missingPosition.id), false);
    assert.equal(journalSources(repository, { kind: 'review', from: '2026-12-29', to: '2026-12-29', filter: missingPosition.id }).items, 0);
    assert.equal(journalSources(repository, { kind: 'review', from: '2026-12-29', to: '2026-12-29', filter: savedPosition.id }).items, 1);
    assert.deepEqual(new JournalService(repository).saveDay(request), receipt);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM applications').get()?.count, 1);
    assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
    assert.throws(() => database.prepare('DELETE FROM journal_positions WHERE id=?').run(savedPosition.id), /FOREIGN KEY/);
  } finally { database.close(); }
  database = openDatabase(filename);
  try {
    const reopened = new JournalRepository(database).get('week', week.monday)?.input as WeekInput;
    assert.deepEqual(reopened.results.map(({ storageKey: _key, ...item }) => item), week.results);
    assert.equal(reopened.notes.nextFocus, 'Updated focus');
  } finally { database.close(); }
}));

test('failed relational DDL rolls back every new table, column and backfill while leaving v11 intact', () => withFile(filename => {
  let database = v11(filename);
  position(database);
  legacy(database, 'day', '2026-12-28', { date: '2026-12-28', position: null, done: 'Keep me', proof: '', blocker: '', promotionPoint: false });
  database.exec('CREATE INDEX journal_notes_by_record ON applications(created_at)');
  const before = database.prepare('SELECT * FROM journal_records').all();
  const positionsBefore = database.prepare('SELECT * FROM journal_positions').all();
  database.close();
  assert.throws(() => openDatabase(filename));
  database = new DatabaseSync(filename);
  try {
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 11);
    assert.deepEqual(database.prepare('SELECT * FROM journal_records').all(), before);
    assert.deepEqual(database.prepare('SELECT * FROM journal_positions').all(), positionsBefore);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name='journal_notes'").get()?.count, 0);
    assert.equal(database.prepare('PRAGMA table_info(journal_positions)').all().some(column => column.name === 'title'), false);
  } finally { database.close(); }
}));

test('daily deletion clears relational content and mirror together, retains revision fencing and source counts', () => {
  const database = openDatabase(':memory:');
  try {
    const repository = new JournalRepository(database);
    const service = new JournalService(repository);
    const assigned = position(database);
    const input: DayInput = { date: '2026-12-28', position: assigned, done: 'Temporary text', proof: '', blocker: '', promotionPoint: false };
    service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input });
    assert.equal(journalSources(repository, { kind: 'week', monday: input.date }).items, 1);
    service.deleteDay({ operationId: randomUUID(), expectedRevision: 1, date: input.date });
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM journal_notes').get()?.count, 0);
    assert.equal(database.prepare('SELECT data FROM journal_records').get()?.data, null);
    assert.equal(repository.get('day', input.date)?.revision, 2);
    assert.equal(journalSources(repository, { kind: 'week', monday: input.date }).items, 0);
    assert.throws(() => service.saveDay({ operationId: randomUUID(), expectedRevision: 1, input }));
  } finally { database.close(); }
});

test('position-scoped review notes round-trip independently from global notes and title changes', () => {
  const database = openDatabase(':memory:');
  try {
    const assigned = position(database);
    const repository = new JournalRepository(database);
    const service = new JournalService(repository);
    const input: ReviewInput = { from: '2026-01-01', to: '2026-12-31', currentRole: 'Separate role', targetRole: '',
      reflections: { ...reflections, feedback: 'Global feedback' }, talking, achievements: [],
      positionSections: [{ position: assigned, reflections: { ...reflections, feedback: 'Position feedback' }, talking: { ...talking, ask: 'Position-specific ask' } }] };
    const receipt = service.saveReview({ operationId: randomUUID(), expectedRevision: 0, key: null, input });
    assert.deepEqual(repository.get('review', receipt.key)?.input, input);
    const savedPosition = repository.positions().positions[0]!;
    service.updatePosition({ operationId: randomUUID(), expectedRevision: 0, id: assigned.id,
      input: { title: 'Renamed position', start: savedPosition.start, end: savedPosition.end, targetRole: '' } });
    assert.equal(repository.positions().positions[0]?.title, 'Renamed position');
    assert.deepEqual(repository.get('review', receipt.key)?.input, input);
  } finally { database.close(); }
});

test('missing review evidence links fail closed without silently hiding saved achievements', () => {
  const database = openDatabase(':memory:');
  try {
    const repository = new JournalRepository(database);
    const service = new JournalService(repository);
    const assigned = position(database);
    const receipt = service.saveReview({ operationId: randomUUID(), expectedRevision: 0, key: null,
      input: { from: '2026-01-01', to: '2026-12-31', currentRole: '', targetRole: '', reflections, talking,
        achievements: [{ id: null, date: '2026-12-28', position: assigned, achievement: 'Preserved achievement', impact: '', skill: '' }] } });
    database.exec('DELETE FROM journal_review_evidence');
    assert.throws(() => repository.get('review', receipt.key), /Incomplete journal review evidence links/);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM journal_notes').get()?.count, 1);
  } finally { database.close(); }
});

test('conflict reconciliation distinguishes legacy duplicates and clears both identities for removed items', () => {
  const publicId = randomUUID();
  const first = { id: publicId, storageKey: 'legacy-first', action: 'First held draft' };
  const second = { id: publicId, storageKey: 'legacy-second', action: 'Second held draft' };
  assert.deepEqual(reconcileJournalItem(first, [second]), { ...first, id: null, storageKey: undefined });
  assert.deepEqual(reconcileJournalItem(second, [second]), second);
  assert.deepEqual(reconcileJournalItem({ id: null, storageKey: 'legacy-null' }, [{ id: null, storageKey: 'legacy-null' }]), { id: null, storageKey: 'legacy-null' });
});

test('removing one duplicate legacy result preserves the surviving internal identity', () => withFile(filename => {
  let database = v11(filename);
  const duplicateId = randomUUID();
  legacy(database, 'week', '2026-12-28', { monday: '2026-12-28', position: null, notes, results: [
    { id: duplicateId, date: '2026-12-28', position: null, action: 'First', impact: '', proof: '', starred: false },
    { id: duplicateId, date: '2026-12-29', position: null, action: 'Second', impact: '', proof: '', starred: false },
  ] });
  database.close();
  database = openDatabase(filename);
  try {
    const repository = new JournalRepository(database);
    const service = new JournalService(repository);
    const input = repository.get('week', '2026-12-28')?.input as WeekInput;
    const survivor = input.results[0]!;
    service.saveWeek({ operationId: randomUUID(), expectedRevision: 7, input: { ...input, results: [survivor] } });
    const current = repository.get('week', '2026-12-28')?.input as WeekInput;
    assert.deepEqual(current.results, [survivor]);
    assert.deepEqual(reconcileJournalItem(survivor, current.results), survivor);
    const tampered = { ...current, results: [{ ...survivor, storageKey: 'another-record' }] };
    assert.throws(() => service.saveWeek({ operationId: randomUUID(), expectedRevision: 8, input: tampered }));
    assert.deepEqual((repository.get('week', '2026-12-28')?.input as WeekInput).results, [survivor]);
  } finally { database.close(); }
}));
