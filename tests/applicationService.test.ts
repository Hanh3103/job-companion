import { memoryChangeLog } from './helpers/memoryChangeLog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyApplication, type Application, type ApplicationInput } from '../src/shared/contracts/application';
import type { ApplicationRepository } from '../src/main/features/applications/applicationRepository';
import { ApplicationNotFoundError, ApplicationService } from '../src/main/features/applications/applicationService';

const applicationId = '00000000-0000-4000-8000-000000000001';
const secondId = '00000000-0000-4000-8000-000000000002';
const originalTimestamp = '2026-01-01T00:00:00.000Z';
const updatedTimestamp = '2026-01-02T00:00:00.000Z';

function validInput(): ApplicationInput {
  return { ...emptyApplication(), position: 'Developer', company: 'Example Company' };
}

function application(overrides: Partial<Application> = {}): Application {
  return {
    ...validInput(), id: applicationId,
    createdAt: originalTimestamp, updatedAt: originalTimestamp,
    ...overrides,
  };
}

function memoryRepository(initial: Application[] = []): ApplicationRepository {
  const applications = new Map(initial.map((record) => [record.id, record]));
  return {
    list: () => [...applications.values()],
    findById: (id) => applications.get(id) ?? null,
    create: (record) => { applications.set(record.id, record); },
    update: (record) => {
      if (!applications.has(record.id)) return false;
      applications.set(record.id, record);
      return true;
    },
    remove: (id) => applications.delete(id),
  };
}

function createService(repository: ApplicationRepository): ApplicationService {
  return new ApplicationService(repository, memoryChangeLog(), {
    createId: () => applicationId,
    now: () => updatedTimestamp,
  });
}

test('service filters status and sorts deadlines with missing dates last', () => {
  const repository = memoryRepository([
    application({ id: secondId, status: 'Applied', deadline: '' }),
    application({ status: 'Applied', deadline: '2026-02-01' }),
    application({ id: '00000000-0000-4000-8000-000000000003', status: 'Wishlist', deadline: '2026-01-01' }),
  ]);
  const service = createService(repository);
  assert.deepEqual(service.list('Applied').map((record) => record.id), [applicationId, secondId]);
  assert.equal(service.list('All').length, 3);
});

test('equal deadlines are ordered by id without changing repository order', () => {
  const repository = memoryRepository([application({ id: secondId }), application()]);
  const service = createService(repository);
  assert.deepEqual(service.list('All').map((record) => record.id), [applicationId, secondId]);
  assert.deepEqual(repository.list().map((record) => record.id), [secondId, applicationId]);
});

test('create validates input and returns persisted metadata', () => {
  const repository = memoryRepository();
  const record = createService(repository).create({ ...validInput(), company: '  Example Company  ' });
  assert.equal(record.company, 'Example Company');
  assert.equal(record.id, applicationId);
  assert.equal(record.createdAt, updatedTimestamp);
  assert.equal(record.updatedAt, updatedTimestamp);
  assert.deepEqual(repository.findById(applicationId), record);
});

test('update preserves id and creation time', () => {
  const repository = memoryRepository([application()]);
  const record = createService(repository).update(applicationId, { ...validInput(), status: 'Applied' });
  assert.equal(record.id, applicationId);
  assert.equal(record.createdAt, originalTimestamp);
  assert.equal(record.updatedAt, updatedTimestamp);
  assert.equal(record.status, 'Applied');
  assert.deepEqual(repository.findById(applicationId), record);
});

test('invalid create and update cannot overwrite saved data', () => {
  const original = application();
  const repository = memoryRepository([original]);
  const service = createService(repository);
  assert.throws(() => service.create({ ...validInput(), position: '   ' }));
  assert.throws(() => service.update(applicationId, { ...validInput(), company: '' }));
  assert.deepEqual(repository.list(), [original]);
});

test('missing update and delete report not found', () => {
  const service = createService(memoryRepository());
  assert.throws(() => service.update(applicationId, validInput()), ApplicationNotFoundError);
  assert.throws(() => service.remove(applicationId), ApplicationNotFoundError);
});

test('a record removed between lookup and update does not report success', () => {
  const repository = { ...memoryRepository([application()]), update: () => false };
  assert.throws(() => createService(repository).update(applicationId, { ...validInput(), status: 'Applied' }), ApplicationNotFoundError);
});

test('storage failures propagate instead of returning successful writes', () => {
  const storageError = new Error('Simulated storage failure');
  const fail = (): never => { throw storageError; };
  const repository: ApplicationRepository = {
    ...memoryRepository([application()]), create: fail, update: fail, remove: fail,
  };
  const service = createService(repository);
  assert.throws(() => service.create(validInput()), (error) => error === storageError);
  assert.throws(() => service.update(applicationId, { ...validInput(), status: 'Applied' }), (error) => error === storageError);
  assert.throws(() => service.remove(applicationId), (error) => error === storageError);
});

test('remove returns null only after the repository deletes the record', () => {
  const repository = memoryRepository([application()]);
  assert.equal(createService(repository).remove(applicationId), null);
  assert.equal(repository.findById(applicationId), null);
});
