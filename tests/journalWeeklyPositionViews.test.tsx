import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { JournalAssignment, JournalPosition } from '../src/shared/contracts/journal';
import { newDay, newWeek, newReview, serializeWeek } from '../src/renderer/features/journal/models/journalDrafts';
import type { JournalPresenter } from '../src/renderer/features/journal/presenters/useJournalPresenter';
import { JournalDay } from '../src/renderer/features/journal/views/JournalDay';
import { JournalWeek } from '../src/renderer/features/journal/views/JournalWeek';
import { JournalReview } from '../src/renderer/features/journal/views/JournalReview';

const assigned: JournalAssignment = { id: '11111111-1111-4111-8111-111111111111', title: 'Software Engineer II' };
const positions: JournalPosition[] = [{ ...assigned!, start: '2026-01-01', end: null, targetRole: '', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' }];
const noAction = (): void => {};
function presenter(position: JournalAssignment | undefined): JournalPresenter {
  const week = newWeek('2026-12-21', positions);
  week.input.position = position;
  week.input.results = [{ id: '22222222-2222-4222-8222-222222222222', draftKey: 'result-one', date: '2026-12-22', position: assigned,
    action: 'Original result', impact: 'Original impact', proof: 'Original proof', starred: true }];
  return {
    week, day: newDay('2026-12-22', positions), review: newReview(), timeline: { positions, revision: 1 },
    refresh: 0, reviewEpoch: 0, isBusy: false, uncertain: null, error: '',
    setTab: noAction, navigate: noAction, save: async () => true, editWeek: noAction, editReview: noAction,
    chooseWeekPosition: noAction, setPositionDirty: noAction, startReview: noAction,
  } as unknown as JournalPresenter;
}

function dayPresenter(position: JournalAssignment | undefined): JournalPresenter {
  const day = newDay('2026-12-22', positions);
  day.input.position = position;
  return {
    day, timeline: { positions, revision: 1 }, refresh: 0, isBusy: false, uncertain: null, error: '',
    navigate: noAction, save: async () => true, editDay: noAction, setError: noAction, setDeletionHold: noAction,
    setExternalBusy: noAction, protect: noAction, mutate: async () => false, reconcile: async () => {},
    setDay: noAction, cancelUncommitted: noAction,
  } as unknown as JournalPresenter;
}

test('Day displays its timeline position read-only and leaves position changes to Year', () => {
  const markup = renderToStaticMarkup(<JournalDay presenter={dayPresenter(assigned)} />);
  assert.ok(markup.includes('Software Engineer II'));
  assert.ok(markup.includes('Change date'));
  assert.equal(markup.includes('Change date or position'), false);
  assert.equal(markup.includes('Position for this day'), false);
  assert.equal(markup.includes('Choose position'), false);
  assert.equal(markup.includes('<select'), false);
});

test('new Day entries use the sole active position or explicit Unassigned', () => {
  assert.equal(newDay('2026-12-22', positions).input.position?.id, assigned.id);
  assert.equal(newDay('2025-12-22', positions).input.position, null);
});

test('Week displays read-only recap and evidence positions with no position dropdowns', () => {
  const value = presenter(assigned);
  const before = JSON.stringify(serializeWeek(value.week.input));
  const markup = renderToStaticMarkup(<JournalWeek presenter={value} />);
  assert.ok(markup.includes('Software Engineer II'));
  assert.ok(markup.includes('Manage in Year'));
  assert.ok(markup.includes('Change week'));
  assert.equal(markup.includes('Change week or position'), false);
  assert.equal(markup.includes('<select'), false);
  assert.equal(markup.includes('Choose position'), false);
  assert.equal(JSON.stringify(serializeWeek(value.week.input)), before);
});

test('Year owns the weekly recap and result position pickers without rewriting evidence', () => {
  const value = presenter(assigned);
  const before = JSON.stringify(serializeWeek(value.week.input));
  const markup = renderToStaticMarkup(<JournalReview presenter={value} />);
  assert.ok(markup.includes('Weekly recap position'));
  assert.ok(markup.includes('Position for this week'));
  assert.ok(markup.includes('Position for result 1'));
  assert.ok(markup.includes('data-journal-path="weekly.position"'));
  assert.ok(markup.includes('data-journal-path="weekly.results.0.position"'));
  assert.ok(markup.includes('Return to Week'));
  assert.equal(JSON.stringify(serializeWeek(value.week.input)), before);
});

test('an unresolved weekly position points to Year and remains different from explicit Unassigned', () => {
  const unresolved = renderToStaticMarkup(<JournalWeek presenter={presenter(undefined)} />);
  assert.ok(unresolved.includes('Set position in Year'));
  assert.ok(unresolved.includes('position in the Year tab before saving.'));
  const unassigned = renderToStaticMarkup(<JournalWeek presenter={presenter(null)} />);
  assert.ok(unassigned.includes('Unassigned'));
  assert.equal(unassigned.includes('position in the Year tab before saving.'), false);
});
