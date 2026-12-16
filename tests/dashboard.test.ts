import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDashboard } from '../src/renderer/features/dashboard/models/dashboardModel';
import { buildActivityTimeline } from '../src/renderer/features/activity/models/activityTimeline';
import type { ActivityBundle, ApplicationEntry, DashboardData, Interview } from '../src/shared/contracts/activity';
import { makeApplication } from './fixtures/applications';

const application = makeApplication();
const now = '2026-12-16T12:00:00.000Z';

function interview(overrides: Partial<Interview> = {}): Interview {
  return {
    id: '00000000-0000-4000-8000-000000000002', applicationId: application.id,
    title: 'Interview', localDate: '2026-12-18', localTime: '10:00',
    timeZone: 'UTC', utcOffset: '+00:00', status: 'scheduled', notes: '',
    startsAt: '2026-12-18T10:00:00.000Z', createdAt: now, updatedAt: now,
    ...overrides,
  };
}

function entry(overrides: Partial<ApplicationEntry> = {}): ApplicationEntry {
  return {
    id: '00000000-0000-4000-8000-000000000003', applicationId: application.id,
    kind: 'followUp', title: 'Follow up', body: '', dueDate: '2026-12-19', state: 'open',
    createdAt: now, updatedAt: now, ...overrides,
  };
}

test('dashboard totals include every tracked status and empty shares are zero', () => {
  const empty = buildDashboard({ applications: [], interviews: [], entries: [] }, now);
  assert.equal(empty.total, 0);
  assert.equal(empty.stages.length, 6);
  assert.ok(empty.stages.every((stage) => stage.share === 0 && stage.count === 0));
  const data: DashboardData = {
    applications: [application, makeApplication({ id: 'other', status: 'Rejected' })],
    interviews: [], entries: [],
  };
  const dashboard = buildDashboard(data, now);
  assert.equal(dashboard.total, 2);
  assert.equal(dashboard.stages.find((stage) => stage.status === 'Rejected')?.share, 50);
});

test('upcoming interviews exclude past, completed, canceled, and unowned entries', () => {
  const future = interview();
  const atBoundary = interview({ id: 'boundary', startsAt: now });
  const data: DashboardData = {
    applications: [application],
    interviews: [future, interview({ id: 'old', startsAt: '2026-12-15T00:00:00.000Z' }),
      interview({ id: 'complete', status: 'completed' }), interview({ id: 'cancel', status: 'canceled' }),
      interview({ id: 'orphan', applicationId: 'missing' }), atBoundary],
    entries: [],
  };
  assert.deepEqual(buildDashboard(data, now).upcoming.map((record) => record.id), ['boundary', future.id]);
  assert.equal(data.interviews[0], future);
});

test('dashboard includes open overdue and undated follow-ups, but not notes or completed entries', () => {
  const overdue = entry({ id: 'overdue', dueDate: '2026-12-01' });
  const undated = entry({ id: 'undated', dueDate: '' });
  const data: DashboardData = {
    applications: [application], interviews: [],
    entries: [undated, entry({ id: 'note', kind: 'note', dueDate: '' }),
      entry({ id: 'done', state: 'done' }), overdue, entry({ id: 'orphan', applicationId: 'missing' })],
  };
  assert.deepEqual(buildDashboard(data, now).followUps.map((record) => record.id), ['overdue', 'undated']);
});

test('timeline keeps editable entries distinct from immutable system events and uses creation time', () => {
  const personal = entry({ createdAt: '2026-12-15T10:00:00.000Z', updatedAt: '2026-12-17T10:00:00.000Z' });
  const bundle: ActivityBundle = {
    interviews: [], entries: [personal],
    events: [{ id: 'event', applicationId: application.id, kind: 'entry_updated', summary: 'Follow-up edited.', occurredAt: now }],
  };
  const timeline = buildActivityTimeline(bundle);
  assert.deepEqual(timeline.map((item) => item.source), ['system', 'personal']);
  assert.equal(timeline[1]?.occurredAt, personal.createdAt);
  assert.deepEqual(bundle.entries, [personal]);
});
