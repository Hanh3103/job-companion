import test from 'node:test';
import assert from 'node:assert/strict';
import { statuses } from '../src/shared/contracts/application';
import {
  buildPipelineColumns,
  defaultPipelineQuery,
  hasActivePipelineFilters,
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

test('search matches company, position, or location case-insensitively with trimming', () => {
  const matchCompany = makeApplication({ company: 'Northwind Labs', position: 'Backend Engineer', location: 'Hanoi' });
  const matchPosition = makeApplication({ id: secondId, company: 'Contoso', position: 'Frontend Lead', location: 'Da Nang' });
  const matchLocation = makeApplication({ id: thirdId, company: 'Fabrikam', position: 'Data Analyst', location: 'Tokyo' });
  const records = [matchCompany, matchPosition, matchLocation];

  assert.deepEqual(selectApplications(records, { search: '  northwind  ' }), [matchCompany]);
  assert.deepEqual(selectApplications(records, { search: 'FRONTEND' }), [matchPosition]);
  assert.deepEqual(selectApplications(records, { search: 'tokyo' }), [matchLocation]);
  assert.deepEqual(selectApplications(records, { search: '   ' }).length, 3);
});

test('multi-attribute filters combine with logical AND and detect active state', () => {
  const target = makeApplication({
    status: 'Applied',
    workMode: 'Remote',
    locationCategory: 'Overseas',
    requiredLanguages: ['English', 'Japanese'],
  });
  const other = makeApplication({
    id: secondId,
    status: 'Applied',
    workMode: 'Onsite',
    locationCategory: 'Domestic',
    requiredLanguages: ['Vietnamese'],
  });
  const records = [target, other];

  assert.equal(hasActivePipelineFilters(defaultPipelineQuery), false);
  const query = {
    ...defaultPipelineQuery,
    status: 'Applied' as const,
    workMode: 'Remote' as const,
    locationCategory: 'Overseas' as const,
    language: 'Japanese' as const,
  };
  assert.equal(hasActivePipelineFilters(query), true);
  assert.deepEqual(selectApplications(records, query), [target]);
  assert.deepEqual(buildPipelineColumns(records, query), [{ status: 'Applied', applications: [target] }]);
});

test('sort orders support updated-desc, applied-desc, and company-asc', () => {
  const alpha = makeApplication({
    id: thirdId,
    company: 'Alpha Corp',
    position: 'Engineer',
    appliedDate: '2026-01-05',
    updatedAt: '2026-01-10T00:00:00.000Z',
  });
  const beta = makeApplication({
    id: secondId,
    company: 'Beta Studio',
    position: 'Designer',
    appliedDate: '',
    updatedAt: '2026-01-15T00:00:00.000Z',
  });
  const gamma = makeApplication({
    company: 'Gamma Inc',
    position: 'Architect',
    appliedDate: '2026-01-20',
    updatedAt: '2026-01-12T00:00:00.000Z',
  });
  const records = [gamma, beta, alpha];

  assert.deepEqual(selectApplications(records, { sort: 'updated-desc' }), [beta, gamma, alpha]);
  assert.deepEqual(selectApplications(records, { sort: 'applied-desc' }), [gamma, alpha, beta]);
  assert.deepEqual(selectApplications(records, { sort: 'company-asc' }), [alpha, beta, gamma]);
});
