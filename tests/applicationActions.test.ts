import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getApplicationInput,
  type Application,
  type ApplicationApi,
  type ApplicationInput,
} from '../src/shared/contracts/application';
import { updateApplicationStatus } from '../src/renderer/features/applications/applicationActions';
import { buildPipelineColumns } from '../src/renderer/features/applications/models/applicationPipeline';
import { makeApplication } from './fixtures/applications';

function clientWithUpdate(update: ApplicationApi['update']): ApplicationApi {
  const unexpected = async (): Promise<never> => { throw new Error('Unexpected API operation'); };
  return { list: unexpected, create: unexpected, update, remove: unexpected };
}

test('stage updates send the full strict input without identity or timestamps', async () => {
  const original = makeApplication({
    position: 'Kỹ sư phần mềm',
    location: 'Hà Nội',
    requiredLanguages: ['Vietnamese', 'English'],
    jobDescription: 'Preserve this text.',
  });
  const saved: Application = { ...original, status: 'Applied', updatedAt: '2026-01-02T00:00:00.000Z' };
  const calls: { id: string; input: ApplicationInput }[] = [];
  const client = clientWithUpdate(async (id, input) => {
    calls.push({ id, input });
    return { ok: true, data: saved };
  });

  const result = await updateApplicationStatus(client, original, 'Applied');
  assert.deepEqual(calls, [{ id: original.id, input: { ...getApplicationInput(original), status: 'Applied' } }]);
  assert.equal(Object.hasOwn(calls[0]?.input ?? {}, 'id'), false);
  assert.equal(Object.hasOwn(calls[0]?.input ?? {}, 'createdAt'), false);
  assert.equal(Object.hasOwn(calls[0]?.input ?? {}, 'updatedAt'), false);
  assert.deepEqual(result, { ok: true, data: saved });
  assert.equal(original.status, 'Wishlist');
});

test('selecting the saved stage does not write', async () => {
  const original = makeApplication();
  const client = clientWithUpdate(async () => { throw new Error('Must not write'); });
  assert.deepEqual(await updateApplicationStatus(client, original, 'Wishlist'), { ok: true, data: original });
});

test('denied, validation, not-found, and storage failures retain the original record', async () => {
  const original = makeApplication();
  for (const code of ['DENIED', 'VALIDATION', 'NOT_FOUND', 'STORAGE'] as const) {
    const failure = { ok: false, code, message: 'Simulated safe error' } as const;
    const client = clientWithUpdate(async () => failure);
    assert.deepEqual(await updateApplicationStatus(client, original, 'Offer'), failure);
    assert.equal(original.status, 'Wishlist');
    assert.equal(buildPipelineColumns([original], 'All')[0]?.applications.length, 1);
  }
});

test('transport errors reject without mutating the saved record', async () => {
  const original = makeApplication();
  const client = clientWithUpdate(async () => { throw new Error('Simulated transport failure'); });
  await assert.rejects(updateApplicationStatus(client, original, 'Applied'), /Simulated transport failure/);
  assert.equal(original.status, 'Wishlist');
});

test('a successful move changes grouping and can remove a record from the active filter', async () => {
  const original = makeApplication();
  const saved: Application = { ...original, status: 'Rejected' };
  const result = await updateApplicationStatus(clientWithUpdate(async () => ({ ok: true, data: saved })), original, 'Rejected');
  assert.ok(result.ok);
  assert.equal(buildPipelineColumns([result.data], 'Wishlist')[0]?.applications.length, 0);
  assert.equal(buildPipelineColumns([result.data], 'Rejected')[0]?.applications.length, 1);
});

test('invalid saved input returns validation without calling the bridge', async () => {
  const original = makeApplication({ company: '' });
  const client = clientWithUpdate(async () => { throw new Error('Must not write invalid input'); });
  const result = await updateApplicationStatus(client, original, 'Applied');
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'VALIDATION');
});
