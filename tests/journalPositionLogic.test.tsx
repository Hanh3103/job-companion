import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { openDatabase } from '../src/main/infrastructure/database/openDatabase';
import { JournalRepository } from '../src/main/features/journal/journalRepository';
import { JournalService } from '../src/main/features/journal/journalService';
import { journalSources } from '../src/main/features/journal/journalSources';
import { resolveJournalPosition, resolveJournalWeekPosition, currentJournalPosition } from '../src/shared/contracts/journalPositions';
import { weekInputSchema, type JournalPosition, type JournalDay, type JournalWeek } from '../src/shared/contracts/journal';
import { newDay, newWeek, newReview, draftWeekPoints, draftYearAchievements, appendDraftPoints, appendDraftAchievements } from '../src/renderer/features/journal/models/journalDrafts';
import { JournalReview } from '../src/renderer/features/journal/views/JournalReview';
import type { JournalPresenter } from '../src/renderer/features/journal/presenters/useJournalPresenter';

const timestamp = '2026-12-30T12:00:00.000Z';
const earlier: JournalPosition = { id: '11111111-1111-4111-8111-111111111111', title: 'Engineer I', start: '2025-10-01', end: '2026-05-31', targetRole: 'Engineer II', createdAt: timestamp, updatedAt: timestamp };
const current: JournalPosition = { ...earlier, id: '22222222-2222-4222-8222-222222222222', title: 'Engineer II', start: '2026-06-01', end: null, targetRole: 'Senior Engineer' };
const positions = [earlier, current];
const assigned = { id: current.id, title: current.title };
const date = '2026-12-28';
const day: JournalDay = { key: date, revision: 1, createdAt: timestamp, updatedAt: timestamp, input: { ...newDay(date, []).input, position: null, done: 'Delivered a saved improvement', proof: 'Saved proof' } };
const week: JournalWeek = { key: date, revision: 1, createdAt: timestamp, updatedAt: timestamp, input: { ...newWeek(date, []).input, position: null, results: [{ id: null, date, position: null, action: 'Delivered a saved improvement', impact: '', proof: 'Saved proof', starred: true }] } };

test('one live date resolver handles boundaries, renamed positions, stale hints, gaps, and overlaps', () => {
  assert.deepEqual(resolveJournalPosition('2026-05-31', positions), { id: earlier.id, title: earlier.title });
  assert.deepEqual(resolveJournalPosition('2026-06-01', positions, { id: earlier.id, title: 'Old title' }), assigned);
  assert.deepEqual(resolveJournalPosition(date, [{ ...current, title: 'Renamed role' }], assigned), { id: current.id, title: 'Renamed role' });
  assert.equal(resolveJournalPosition('2025-09-30', positions), null);
  const overlapping = { ...current, id: '33333333-3333-4333-8333-333333333333' };
  assert.equal(resolveJournalPosition(date, [current, overlapping]), null);
  assert.deepEqual(resolveJournalPosition(date, [current, overlapping], assigned), assigned);
});

test('default position is the latest open position or latest closed position, independent of array order', () => {
  assert.equal(currentJournalPosition([current, earlier])?.id, current.id);
  assert.equal(currentJournalPosition([{ ...current, end: '2026-12-31' }, earlier])?.id, current.id);
  assert.equal(currentJournalPosition([]), undefined);
});

test('Day to Week to Year uses each evidence date and never mutates saved inputs', () => {
  const before = JSON.stringify({ day, week });
  const weekly = draftWeekPoints([day], positions);
  assert.deepEqual(weekly[0].position, assigned);
  assert.deepEqual(draftYearAchievements([week], { from: date, to: date, filter: current.id, positions })[0].position, assigned);
  assert.equal(draftYearAchievements([week], { from: date, to: date, filter: earlier.id, positions }).length, 0);
  assert.equal(draftYearAchievements([week], { from: '2026-01-01', to: '2026-12-31', filter: 'all', positions }).length, 1);
  const moved = [{ ...current, start: '2026-12-29' }];
  assert.equal(draftYearAchievements([week], { from: date, to: date, filter: current.id, positions: moved }).length, 0);
  assert.equal(JSON.stringify({ day, week }), before);
});

test('re-drafting does not duplicate evidence solely because its old position was null', () => {
  const points = draftWeekPoints([day], positions);
  const input = newWeek(date, positions).input;
  input.results = [{ ...week.input!.results[0], draftKey: 'existing', starred: false }];
  assert.equal(appendDraftPoints(input, points, positions), input);
  const review = newReview().input;
  review.achievements = [{ id: null, draftKey: 'existing', date, position: null, achievement: 'Delivered a saved improvement', impact: 'Saved proof', skill: '' }];
  const proposed = draftYearAchievements([week], { from: date, to: date, filter: 'all', positions });
  assert.equal(appendDraftAchievements(review, proposed, 5, positions), review);
});

test('a role starting Wednesday resolves recap metadata and Wednesday evidence', () => {
  const midweek = { ...current, start: '2026-12-30' };
  assert.deepEqual(resolveJournalWeekPosition(date, [midweek]), assigned);
  assert.equal(resolveJournalPosition(date, [midweek]), null);
  assert.deepEqual(resolveJournalPosition('2026-12-30', [midweek]), assigned);
});

test('Year defaults to the current position and scopes header and achievements without changing the review window', () => {
  const review = newReview();
  review.input.from = '2025-10-01'; review.input.to = '2026-12-31';
  review.input.achievements = [
    { id: null, draftKey: 'past', date: '2026-05-31', position: null, achievement: 'Earlier evidence', impact: '', skill: '' },
    { id: null, draftKey: 'current', date, position: { id: earlier.id, title: 'Stale' }, achievement: 'Current evidence', impact: '', skill: '' },
  ];
  review.baseline = JSON.stringify(review.input);
  const before = JSON.stringify(review);
  const noop = () => {};
  const presenter = { review, timeline: { revision: 1, positions }, tab: 'review', reviewEpoch: 0, refresh: 0, editReview: noop, save: async () => true } as unknown as JournalPresenter;
  const html = renderToStaticMarkup(<JournalReview presenter={presenter} />);
  assert.ok(html.includes('value="' + current.id + '" selected=""'));
  assert.ok(html.includes('Senior Engineer'));
  assert.match(html, /hidden=""[^>]*>.*?Earlier evidence/s);
  assert.ok(html.includes('All positions (2025-10-01 – 2026-12-31)'));
  assert.equal(JSON.stringify(review), before);
});

test('saved null attribution stays readable and Year inventory matches date-resolved proposals after timeline edits', () => {
  const db = openDatabase(':memory:');
  const repository = new JournalRepository(db, () => timestamp);
  const service = new JournalService(repository);
  try {
    repository.write('week', date, week.input, 0);
    const before = repository.get('week', date);
    const plan = service.previewPosition({ input: { title: current.title, start: '2026-12-29', targetRole: current.targetRole }, closeId: null, expectedRevision: 0 });
    const created = service.confirmPosition({ token: plan.token, operationId: randomUUID() });
    assert.equal(journalSources(repository, { kind: 'review', from: date, to: '2026-12-31', filter: created.key }).items, 0);
    service.updatePosition({ id: created.key, operationId: randomUUID(), expectedRevision: 1, input: { title: 'Renamed role', start: date, end: null, targetRole: 'Next role' } });
    const counts = journalSources(repository, { kind: 'review', from: date, to: '2026-12-31', filter: created.key });
    const proposals = draftYearAchievements([repository.get('week', date) as JournalWeek], { from: date, to: '2026-12-31', filter: created.key, positions: repository.positions().positions });
    assert.equal(counts.records, 1); assert.equal(counts.items, proposals.length);
    assert.equal(counts.revisions[0].position?.title, 'Renamed role');
    assert.deepEqual(repository.get('week', date), before);
  } finally { db.close(); }
});

test('new position closes its predecessor atomically without rewriting old entries and rejects stale edits', () => {
  const db = openDatabase(':memory:'); const repository = new JournalRepository(db, () => timestamp); const service = new JournalService(repository);
  try {
    const first = service.confirmPosition({ operationId: randomUUID(), token: service.previewPosition({ input: { title: 'First role', start: '2026-01-01', targetRole: '' }, closeId: null, expectedRevision: 0 }).token });
    const saved = service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: { ...day.input!, date: '2026-05-31' } });
    const before = repository.get('day', saved.key);
    const second = service.confirmPosition({ operationId: randomUUID(), token: service.previewPosition({ input: { title: 'Second role', start: '2026-06-01', targetRole: '' }, closeId: null, expectedRevision: 1 }).token });
    assert.equal(repository.positions().positions.find(position => position.id === first.key)?.end, '2026-05-31');
    assert.equal(currentJournalPosition(repository.positions().positions)?.id, second.key);
    assert.deepEqual(repository.get('day', saved.key), before);
    assert.throws(() => service.updatePosition({ operationId: randomUUID(), expectedRevision: 1, id: second.key, input: { title: 'Stale', start: '2026-06-01', end: null, targetRole: '' } }));
  } finally { db.close(); }
});

test('midweek first-position recaps save, while new entries without a covering position are rejected', () => {
  const db = openDatabase(':memory:'); const repository = new JournalRepository(db, () => timestamp); const service = new JournalService(repository);
  try {
    assert.throws(() => service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: day.input! }));
    service.confirmPosition({ operationId: randomUUID(), token: service.previewPosition({ input: { title: 'First role', start: '2026-12-30', targetRole: '' }, closeId: null, expectedRevision: 0 }).token });
    const input = weekInputSchema.parse({ ...week.input!, results: [{ ...week.input!.results[0], date: '2026-12-30' }] });
    assert.equal(service.saveWeek({ operationId: randomUUID(), expectedRevision: 0, input }).revision, 1);
  } finally { db.close(); }
});
