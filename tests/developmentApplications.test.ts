import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { configureDevelopmentStorage } from '../src/main/infrastructure/developmentStorage';
import { developmentApplicationInputs, seedDevelopmentApplications } from '../src/main/features/applications/developmentApplications';
import { applicationInput, emptyApplication } from '../src/shared/contracts/application';
import { openDatabase } from '../src/main/infrastructure/database/openDatabase';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';

function host(directory: string, isPackaged = false) {
  const paths = { userData: directory, sessionData: path.join(directory, 'normal-session') };
  return { isPackaged, paths, getPath: (_name: 'userData') => paths.userData,
    setPath: (name: 'userData' | 'sessionData', value: string) => { paths[name] = value; } };
}
function service(database: ReturnType<typeof openDatabase>): ApplicationService {
  return new ApplicationService(new SqliteApplicationRepository(database), new SqliteActivityRepository(database));
}

test('development storage is opt-in to the unpackaged watcher and leaves normal launches untouched', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-dev-gate-'));
  try {
    const normal = host(root);
    assert.equal(configureDevelopmentStorage(normal, ['electron', '.']), null);
    assert.equal(normal.paths.userData, root);
    const packaged = host(root, true);
    assert.equal(configureDevelopmentStorage(packaged, ['app', '--dev-reload']), null);
    assert.equal(packaged.paths.userData, root);
    assert.equal(existsSync(path.join(root, 'development')), false);
    const development = host(root);
    const storage = configureDevelopmentStorage(development, ['electron', '.', '--dev-reload'])!;
    assert.equal(storage.databasePath, path.join(root, 'development', 'applications.sqlite'));
    assert.equal(existsSync(storage.databasePath), false);
    assert.equal(development.paths.userData, path.join(root, 'development'));
    assert.equal(development.paths.sessionData, path.join(root, 'development', 'session'));
    assert.ok(existsSync(development.paths.sessionData));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('sample inputs are valid, clearly fictional, and cover Backlog, Resume, and Interview', () => {
  const inputs = developmentApplicationInputs();
  assert.equal(inputs.length, 3);
  assert.deepEqual(inputs.map(input => input.status).sort(), ['Backlog', 'Interview', 'Resume']);
  for (const input of inputs) {
    assert.equal(applicationInput.safeParse(input).success, true);
    assert.ok(input.company.startsWith('[Dev sample]'));
    assert.equal(input.appliedDate, '');
    assert.equal(input.applicationLink, '');
  }
});

test('fresh development applications use normal creation history without modifying the normal database', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-dev-seed-'));
  const normalDatabase = openDatabase(path.join(root, 'applications.sqlite'));
  try {
    const normal = service(normalDatabase);
    const saved = normal.create({ ...emptyApplication(), position: 'Existing role', company: 'Existing company' });
    const storage = configureDevelopmentStorage(host(root), ['electron', '.', '--dev-reload'])!;
    const databaseWasMissing = !existsSync(storage.databasePath);
    const database = openDatabase(storage.databasePath);
    try {
      const development = service(database);
      assert.equal(seedDevelopmentApplications(development, storage, databaseWasMissing), 3);
      assert.equal(seedDevelopmentApplications(development, storage, databaseWasMissing), 0);
      assert.equal(development.list('All').length, 3);
      const history = new SqliteActivityRepository(database);
      for (const application of development.list('All')) assert.equal(history.events(application.id).filter(event => event.kind === 'application_created').length, 1);
      assert.deepEqual(normal.list('All'), [saved]);
    } finally { database.close(); }
  } finally { normalDatabase.close(); rmSync(root, { recursive: true, force: true }); }
});

test('restarts retain edits and deletions, and an existing empty database is not refilled', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-dev-restart-'));
  try {
    const initial = configureDevelopmentStorage(host(root), ['electron', '.', '--dev-reload'])!;
    const initialWasMissing = !existsSync(initial.databasePath);
    const first = openDatabase(initial.databasePath);
    try {
      const applications = service(first);
      seedDevelopmentApplications(applications, initial, initialWasMissing);
      const records = applications.list('All');
      const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...input } = records[0];
      applications.update(records[0].id, { ...input, position: 'Edited development role' });
      applications.remove(records[1].id);
    } finally { first.close(); }
    const restart = configureDevelopmentStorage(host(root), ['electron', '.', '--dev-reload'])!;
    assert.equal(existsSync(restart.databasePath), true);
    const restartWasMissing = !existsSync(restart.databasePath);
    const second = openDatabase(restart.databasePath);
    try {
      const applications = service(second);
      assert.equal(seedDevelopmentApplications(applications, restart, restartWasMissing), 0);
      assert.equal(applications.list('All').length, 2);
      assert.ok(applications.list('All').some(application => application.position === 'Edited development role'));
      for (const application of applications.list('All')) applications.remove(application.id);
    } finally { second.close(); }
    const finalStorage = configureDevelopmentStorage(host(root), ['electron', '.', '--dev-reload'])!;
    const finalWasMissing = !existsSync(finalStorage.databasePath);
    const third = openDatabase(finalStorage.databasePath);
    try {
      const applications = service(third);
      assert.equal(seedDevelopmentApplications(applications, finalStorage, finalWasMissing), 0);
      assert.deepEqual(applications.list('All'), []);
    } finally { third.close(); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('normal launches do not inspect or populate applications through the development initializer', () => {
  const applications = { list: () => { throw new Error('Must not read normal applications'); } } as unknown as ApplicationService;
  assert.equal(seedDevelopmentApplications(applications, null), 0);
  assert.equal(seedDevelopmentApplications(applications, { databasePath: 'unused' }, false), 0);
});

test('a database created after profile configuration is still treated as existing', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-dev-race-'));
  try {
    const storage = configureDevelopmentStorage(host(root), ['electron', '.', '--dev-reload'])!;
    assert.equal(existsSync(storage.databasePath), false);
    // Simulate a different launch creating an empty DB before this launch owns the lock.
    const other = openDatabase(storage.databasePath);
    other.close();
    const wasMissingAfterLock = !existsSync(storage.databasePath);
    const database = openDatabase(storage.databasePath);
    try {
      const applications = service(database);
      assert.equal(seedDevelopmentApplications(applications, storage, wasMissingAfterLock), 0);
      assert.deepEqual(applications.list('All'), []);
    } finally { database.close(); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
