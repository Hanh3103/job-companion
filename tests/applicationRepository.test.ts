import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { emptyApplication, getApplicationInput } from '../src/shared/contracts/application';
import { openDatabase, currentDatabaseVersion } from '../src/main/infrastructure/database/openDatabase';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { ApplicationService } from '../src/main/features/applications/applicationService';

test('existing version-one records remain readable and writable without changing the storage format', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-test-'));
  const filename = path.join(directory, 'applications.sqlite');
  let database: DatabaseSync | undefined;
  const id = '00000000-0000-4000-8000-000000000001';
  const createdAt = '2026-01-01T00:00:00.000Z';
  const input = { ...emptyApplication(), position: 'Developer', company: 'Example Company' };

  try {
    database = new DatabaseSync(filename);
    database.exec(
      'CREATE TABLE applications(id TEXT PRIMARY KEY,data TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);' +
      ' PRAGMA user_version=1;',
    );
    database.prepare('INSERT INTO applications VALUES(?,?,?,?)').run(
      id, JSON.stringify(Object.fromEntries(Object.entries({ ...input, status: 'Saved' })
        .filter(([key]) => key !== 'interviewStage'))), createdAt, createdAt,
    );
    database.close();
    database = undefined;
    database = openDatabase(filename);
    const repository = new SqliteApplicationRepository(database);
    const service = new ApplicationService(repository, new SqliteActivityRepository(database), { now: () => '2026-01-02T00:00:00.000Z' });
    const existing = service.list('All')[0];
    assert.ok(existing);
    assert.deepEqual(getApplicationInput(existing), input);
    assert.equal(existing.createdAt, createdAt);

    const updated = service.update(id, { ...input, status: 'Resume' });
    assert.equal(updated.createdAt, createdAt);
    assert.deepEqual(repository.findById(id), updated);
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);

    const row = database.prepare('SELECT data FROM applications WHERE id=?').get(id);
    assert.equal(typeof row?.data, 'string');
    assert.equal(row?.data, JSON.stringify(getApplicationInput(updated)));
    assert.equal(service.remove(id), null);
    assert.deepEqual(service.list('All'), []);
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
