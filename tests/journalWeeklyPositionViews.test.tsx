import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import type { JournalAssignment, JournalPosition } from '../src/shared/contracts/journal';
import { initialWeek, newDay, newWeek, newReview, serializeWeek } from '../src/renderer/features/journal/models/journalDrafts';
import { journalMonday, todayDate } from '../src/shared/contracts/journalCalendar';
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

test('Week initially targets the current Monday to Sunday week', () => {
  assert.equal(initialWeek(), journalMonday(todayDate()));
});

test('Week matches the reference controls without date or position editors', () => {
  const value = presenter(assigned);
  const before = JSON.stringify(serializeWeek(value.week.input));
  const markup = renderToStaticMarkup(<JournalWeek presenter={value} />);
  assert.ok(markup.includes('Software Engineer II'));
  assert.equal(markup.includes('Manage in Year'), false);
  assert.equal(markup.includes('Change week'), false);
  assert.equal(markup.includes('Open Year'), false);
  assert.equal(markup.includes('Evidence date'), false);
  assert.equal(markup.includes('type="date"'), false);
  assert.equal((markup.match(/<input/g) ?? []).length, 3);
  assert.equal((markup.match(/<textarea/g) ?? []).length, 5);
  assert.ok(markup.includes('Save week'));
  assert.ok(markup.includes('journal-field-count'));
  assert.ok(markup.includes('journal-visually-hidden'));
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
  assert.ok(markup.includes('Summary settings'));
  assert.ok(markup.includes('data-journal-path="weekly.results.0.date"'));
  assert.ok(markup.includes('This week'));
  assert.equal(markup.includes('<details class="journal-summary-settings" open'), false);
  assert.equal(JSON.stringify(serializeWeek(value.week.input)), before);
});

test('an unresolved weekly position points to Year and remains different from explicit Unassigned', () => {
  const unresolved = renderToStaticMarkup(<JournalWeek presenter={presenter(undefined)} />);
  assert.ok(unresolved.includes('Set position in Year'));
  assert.equal(unresolved.includes('Open Year'), false);
  const unassigned = renderToStaticMarkup(<JournalWeek presenter={presenter(null)} />);
  assert.ok(unassigned.includes('Unassigned'));
  assert.equal(unassigned.includes('Set position in Year'), false);
});

test('Year follows the HTML section order and restores the review window fields', () => {
  const value = presenter(assigned);
  const markup = renderToStaticMarkup(<JournalReview presenter={value} />);
  const labels = ['Year-end summary header', 'Review period and position', 'Draft year from weekly recaps', 'Top achievements', 'Annual review reflections', 'Meeting talking points', 'Last year history'];
  let previous = -1;
  for (const label of labels) {
    const index = markup.indexOf('aria-label="' + label + '"');
    assert.ok(index > previous, label + ' should appear in reference order');
    previous = index;
  }
  assert.ok(markup.includes('data-journal-path="from"'));
  assert.ok(markup.includes('data-journal-path="to"'));
  const header = markup.slice(markup.indexOf('aria-label="Year-end summary header"'), markup.indexOf('</section>'));
  assert.equal(header.includes('<button'), false);
  assert.equal(markup.includes('aria-label="Position notes"'), false);
  assert.ok(markup.includes('Save summary'));
});

test('out-of-window new evidence stays reachable for correction', () => {
  const value = presenter(assigned);
  value.review.input.from = '2026-01-01';
  value.review.input.to = '2026-06-30';
  value.review.input.achievements = [{ id: null, draftKey: 'draft-outside', date: '2026-12-22', position: assigned, achievement: 'Retained evidence', impact: '', skill: '' }];
  const markup = renderToStaticMarkup(<JournalReview presenter={value} />);
  assert.ok(markup.includes('This edited achievement is outside the review window.'));
  assert.equal(markup.includes('<article hidden'), false);
  assert.ok(markup.includes('data-journal-path="achievements.0.date"'));
});

test('edited saved evidence outside the window stays visible', () => {
  const value = presenter(assigned);
  value.review.input.from = '2026-01-01';
  value.review.input.to = '2026-06-30';
  value.review.input.achievements = [{ id: '33333333-3333-4333-8333-333333333333', draftKey: 'saved-row', date: '2026-05-01', position: assigned, achievement: 'Saved evidence', impact: '', skill: '' }];
  value.review.baseline = JSON.stringify(value.review.input);
  value.review.input.achievements = value.review.input.achievements.map(item => ({ ...item, date: '2026-12-22' }));
  const markup = renderToStaticMarkup(<JournalReview presenter={value} />);
  assert.ok(markup.includes('This edited achievement is outside the review window.'));
  assert.equal(markup.includes('<article hidden'), false);
});

test('unchanged legacy evidence outside the window is retained without a false draft warning', () => {
  const value = presenter(assigned);
  value.review.input.from = '2026-01-01';
  value.review.input.to = '2026-06-30';
  value.review.input.achievements = [{ id: null, storageKey: '44444444-4444-4444-8444-444444444444', draftKey: 'legacy-row', date: '2026-12-22', position: assigned, achievement: 'Historical evidence', impact: '', skill: '' }];
  value.review.baseline = JSON.stringify(value.review.input);
  const before = JSON.stringify(value.review.input);
  const markup = renderToStaticMarkup(<JournalReview presenter={value} />);
  assert.equal(markup.includes('This edited achievement is outside the review window.'), false);
  assert.ok(markup.includes('1 hidden by filters'));
  assert.equal(JSON.stringify(value.review.input), before);
});

test('manual achievement creation immediately returns the three-field draft', () => {
  const input = newReview().input;
  input.from = '2026-01-01'; input.to = '2026-12-31';
  const before = JSON.stringify(input);
  const item = newReviewAchievement(input, positions, 'all', 'direct-card');
  assert.ok(item);
  assert.equal(item.date, input.to);
  assert.deepEqual(item.position, assigned);
  assert.equal(item.achievement, '');
  assert.equal(item.impact, '');
  assert.equal(item.skill, '');
  assert.equal(item.id, null);
  assert.equal(JSON.stringify(input), before);
});

test('selected earlier position uses its last day inside the review window', () => {
  const input = newReview().input;
  input.from = '2026-01-01'; input.to = '2026-12-31';
  const earlier = { ...positions[0], end: '2026-05-31' };
  const item = newReviewAchievement(input, [earlier], earlier.id, 'earlier-role');
  assert.ok(item);
  assert.equal(item.date, '2026-05-31');
  assert.deepEqual(item.position, assigned);
});

test('ambiguous or missing positions remain unresolved instead of being guessed', () => {
  const input = newReview().input;
  input.from = '2026-01-01'; input.to = '2026-12-31';
  const overlapping = { ...positions[0], id: '55555555-5555-4555-8555-555555555555', title: 'Other role' };
  assert.equal(newReviewAchievement(input, [...positions, overlapping], 'all', 'overlap')?.position, undefined);
  assert.equal(newReviewAchievement(input, [], 'all', 'missing')?.position, undefined);
  assert.equal(newReviewAchievement(input, positions, 'unassigned', 'explicit')?.position, null);
});

test('direct add preserves the five-slot cap and rejects an invalid window', () => {
  const input = newReview().input;
  input.from = '2026-01-01'; input.to = '2026-12-31';
  const item = newReviewAchievement(input, positions, 'all', 'first')!;
  input.achievements = Array.from({ length: 5 }, (_, index) => ({ ...item, draftKey: String(index) }));
  assert.equal(newReviewAchievement(input, positions, 'all', 'sixth'), null);
  input.achievements = []; input.from = '2027-01-01';
  assert.equal(newReviewAchievement(input, positions, 'all', 'invalid'), null);
});
