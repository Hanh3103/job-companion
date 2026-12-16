import test from 'node:test';
import assert from 'node:assert/strict';
import { statuses } from '../src/shared/contracts/application';
import {
  buildPipelineColumns,
  selectApplications,
} from '../src/renderer/features/applications/models/applicationPipeline';
import { makeApplication } from './fixtures/applications';

const secondId = '00000000-0000-4000-8000-000000000002';
const thirdId = '00000000-0000-4000-8000-000000000003';

test('All contains every supported stage in contract order, including empty stages', () => {
  const columns = buildPipelineColumns([makeApplication()], 'All');
  assert.deepEqual(columns.map((column) => column.status), [...statuses]);
  assert.equal(columns[0]?.applications.length, 1);
  assert.ok(columns.slice(1).every((column) => column.applications.length === 0));
});

test('each saved application appears once and counts match the dataset', () => {
  const records = statuses.map((status, index) => makeApplication({
    id: '00000000-0000-4000-8000-' + String(index + 1).padStart(12, '0'),
    status,
  }));
  const columns = buildPipelineColumns(records, 'All');
  const grouped = columns.flatMap((column) => column.applications);
  assert.equal(grouped.length, records.length);
  assert.equal(new Set(grouped.map((record) => record.id)).size, records.length);
  assert.ok(columns.every((column) => column.applications.every((record) => record.status === column.status)));
});

test('a specific status filter shows only its column and matching list records', () => {
  const applied = makeApplication({ status: 'Applied' });
  const records = [applied, makeApplication({ id: secondId, status: 'Withdrawn' })];
  assert.deepEqual(buildPipelineColumns(records, 'Applied'), [{ status: 'Applied', applications: [applied] }]);
  assert.deepEqual(selectApplications(records, 'Applied'), [applied]);
  assert.deepEqual(buildPipelineColumns(records, 'Offer'), [{ status: 'Offer', applications: [] }]);
});

test('list and columns use deadline order with blank dates last and stable id ties', () => {
  const first = makeApplication({ deadline: '2026-02-01' });
  const second = makeApplication({ id: secondId, deadline: '2026-02-01' });
  const undated = makeApplication({ id: thirdId });
  const records = [undated, second, first];
  const expected = [first, second, undated];
  assert.deepEqual(selectApplications(records, 'All'), expected);
  assert.deepEqual(buildPipelineColumns(records, 'All')[0]?.applications, expected);
  assert.deepEqual(records, [undated, second, first]);
});

test('empty datasets keep an empty six-stage board and an empty list', () => {
  assert.equal(buildPipelineColumns([], 'All').length, 6);
  assert.ok(buildPipelineColumns([], 'All').every((column) => column.applications.length === 0));
  assert.deepEqual(selectApplications([], 'All'), []);
});
