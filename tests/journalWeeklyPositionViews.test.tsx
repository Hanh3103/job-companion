import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { weekInputSchema, type JournalAssignment, type JournalDay, type JournalPosition, type JournalReview, type JournalWeek } from '../src/shared/contracts/journal';
import { appendDraftAchievements, appendDraftPoints, draftWeekPoints, draftYearAchievements, initialWeek, newDay, newWeek, newReview, newReviewAchievement, resolveDayPosition, savedDay, serializeWeek, toggleDayPromotionInput } from '../src/renderer/features/journal/models/journalDrafts';
import { addJournalDays, journalMonday, todayDate } from '../src/shared/contracts/journalCalendar';
import type { JournalPresenter } from '../src/renderer/features/journal/presenters/useJournalPresenter';
import { JournalDay } from '../src/renderer/features/journal/views/JournalDay';
import { JournalWeek } from '../src/renderer/features/journal/views/JournalWeek';
import { JournalReview } from '../src/renderer/features/journal/views/JournalReview';
import { formatJournalWeekRange, HistoryContent } from '../src/renderer/features/journal/views/JournalControls';
import { WorkJournalPage } from '../src/renderer/features/journal/views/WorkJournalPage';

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

function dayPresenter(position: JournalAssignment | undefined, date = '2026-12-22'): JournalPresenter {
  const day = newDay(date, positions);
  day.input.position = position;
  return {
    day, timeline: { positions, revision: 1 }, refresh: 0, isBusy: false, uncertain: null, error: '',
    navigate: noAction, save: async () => true, toggleDayPromotion: async () => false, editDay: noAction, setError: noAction, setDeletionHold: noAction,
    setExternalBusy: noAction, protect: noAction, mutate: async () => false, reconcile: async () => {},
    setDay: noAction, cancelUncommitted: noAction,
  } as unknown as JournalPresenter;
}

test('Work Journal header omits the Promotion log badge and labels the Day tab without the optional suffix', () => {
  const markup = renderToStaticMarkup(<WorkJournalPage onGuardChange={noAction} onRegisterNavigation={noAction} />);
  const header = markup.slice(markup.indexOf('<header'), markup.indexOf('</header>'));
  assert.ok(header.includes('<h1>Work Journal</h1>'));
  assert.ok(header.includes('Collect weekly achievements, measurable proof, and growth notes for your promotion meeting.'));
  assert.equal(header.includes('Promotion log'), false);
  assert.equal(header.includes('journal-pill'), false);
  assert.equal(markup.includes('Day (optional)'), false);
  assert.match(markup, /id="journal-tab-day"[^>]*>.*?Day<\/button>/s);
});

test('Day displays its timeline position read-only and leaves position changes to Year', () => {
  const markup = renderToStaticMarkup(<JournalDay presenter={dayPresenter(assigned)} />);
  assert.ok(markup.includes('Daily journal'));
  assert.equal(markup.includes(' · Today'), false);
  assert.equal(markup.includes('weekend days logged'), false);
  assert.ok(markup.includes('Prev week'));
  assert.ok(markup.includes('Next week'));
  assert.equal(markup.match(/<button[^>]*aria-label="Next week"([^>]*)>/)?.at(1)?.includes('disabled'), false);
  assert.equal(markup.includes('Previous entry'), false);
  assert.equal(markup.includes('Promotion point'), false);
  assert.equal(markup.includes('Change date'), false);
  assert.equal(markup.includes('Position for this day'), false);
  assert.equal(markup.includes('Choose position'), false);
  assert.equal(markup.includes('<select'), false);
  assert.ok(markup.includes('Software Engineer II'));
});

test('Day names the week context and disables Next week on the current week', () => {
  const current = renderToStaticMarkup(<JournalDay presenter={dayPresenter(assigned, todayDate())} />);
  assert.ok(current.includes('This week'));
  assert.match(current, /<button[^>]*aria-label="Next week"[^>]*disabled/);
  const previous = renderToStaticMarkup(<JournalDay presenter={dayPresenter(assigned, addJournalDays(todayDate(), -7))} />);
  assert.ok(previous.includes('Last week ('));
  const older = renderToStaticMarkup(<JournalDay presenter={dayPresenter(assigned, addJournalDays(todayDate(), -14))} />);
  assert.ok(older.includes('Week of '));
});

test('new Day entries use the sole active position or explicit Unassigned', () => {
  assert.equal(newDay('2026-12-22', positions).input.position?.id, assigned.id);
  assert.equal(newDay('2025-12-22', positions).input.position, undefined);
});

test('day promotion toggles preserve saved fields and clear a promotion-only marker', () => {
  const date = '2026-12-22';
  const base = { ...newDay(date, positions).input, position: assigned, done: 'Shipped a fix', promotionPoint: false };
  const record = { key: date, revision: 2, input: base, createdAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z' };
  const starred = toggleDayPromotionInput(date, positions, record);
  assert.equal(starred.action, 'save');
  assert.equal(starred.input.promotionPoint, true);
  assert.equal(starred.input.done, 'Shipped a fix');
  assert.equal(starred.input.position?.id, assigned.id);
  const marker = { ...record, input: { ...base, done: '', promotionPoint: true } };
  const removed = toggleDayPromotionInput(date, positions, marker);
  assert.equal(removed.action, 'delete');
  assert.equal(removed.input.promotionPoint, false);
  const fresh = toggleDayPromotionInput(date, positions, null);
  assert.equal(fresh.action, 'save');
  assert.equal(fresh.input.promotionPoint, true);
  assert.equal(fresh.input.done, '');
  assert.equal(fresh.input.position?.id, assigned.id);
});

test('Week initially targets the current Monday to Sunday week', () => {
  assert.equal(initialWeek(), journalMonday(todayDate()));
});

test('Week matches the reference controls without date or position editors', () => {
  const value = presenter(assigned);
  const before = JSON.stringify(serializeWeek(value.week.input));
  const markup = renderToStaticMarkup(<JournalWeek presenter={value} />);
  assert.ok(markup.includes('Software Engineer II'));
  assert.ok(markup.includes('Dec 21, 2026 – Dec 25, 2026'));
  assert.ok(markup.includes('about 10 minutes'));
  assert.ok(markup.includes('Prev week'));
  assert.ok(markup.includes('Next week'));
  assert.equal(markup.includes('Manage in Year'), false);
  assert.equal(markup.includes('Change week'), false);
  assert.equal(markup.includes('Open Year'), false);
  assert.equal(markup.includes('Evidence date'), false);
  assert.equal(markup.includes('type="date"'), false);
  assert.equal((markup.match(/<textarea/g) ?? []).length, 5);
  assert.ok(markup.includes('Save week'));
  assert.ok(markup.includes('Snapshots'));
  assert.ok(markup.includes('1 snapshot'));
  assert.ok(markup.includes('Snapshot 1'));
  assert.ok(markup.includes('In year-end summary'));
  assert.ok(markup.includes('+ Add snapshot'));
  assert.ok(markup.includes('Edit'));
  assert.ok(markup.includes('Original result'));
  assert.ok(markup.includes('journal-rich-callout'));
  assert.ok(markup.includes('aria-pressed="true"'));
  assert.ok(markup.includes('journal-filled-star'));
  assert.ok(markup.includes('Beyond my role'));
  assert.ok(markup.includes('Feedback received'));
  assert.ok(markup.includes('Problem solved'));
  assert.ok(markup.includes('Learned or certified'));
  assert.ok(markup.includes('Weekly notes &amp; growth'));
  assert.equal(markup.includes('Last week'), false);
  assert.equal(markup.includes('aria-label="Last week history"'), false);
  assert.ok(markup.includes('journal-field-count'));
  assert.equal(markup.includes('Top results'), false);
  assert.equal(markup.includes('/ 3 max'), false);
  assert.equal(markup.includes('Change week or position'), false);
  assert.equal(markup.includes('<select'), false);
  assert.equal(markup.includes('Choose position'), false);
  assert.equal(JSON.stringify(serializeWeek(value.week.input)), before);
});

test('Week header displays the Monday–Friday range and disables Next week on the current week', () => {
  assert.equal(formatJournalWeekRange('2026-12-28'), 'Dec 28, 2026 – Jan 1, 2027');
  const current = presenter(assigned);
  current.week = newWeek(journalMonday(todayDate()), positions);
  current.week.input.position = assigned;
  const markup = renderToStaticMarkup(<JournalWeek presenter={current} />);
  assert.match(markup, /<button[^>]*aria-label="Next week"[^>]*disabled/);
  const previous = presenter(assigned);
  previous.week = newWeek(addJournalDays(journalMonday(todayDate()), -7), positions);
  previous.week.input.position = assigned;
  const previousMarkup = renderToStaticMarkup(<JournalWeek presenter={previous} />);
  assert.equal(previousMarkup.match(/<button[^>]*aria-label="Next week"([^>]*)>/)?.at(1)?.includes('disabled'), false);
});

test('Snapshots are unlimited and use snapshot labels', () => {
  const value = presenter(assigned);
  value.week.input.results = Array.from({ length: 4 }, (_, index) => ({
    id: null, draftKey: 'snapshot-' + index, date: '2026-12-22', position: assigned,
    action: 'Fictional action ' + (index + 1), impact: '', proof: '', starred: index === 0,
  }));
  const markup = renderToStaticMarkup(<JournalWeek presenter={value} />);
  assert.ok(markup.includes('4 snapshots'));
  assert.ok(markup.includes('Snapshot 4'));
  assert.ok(markup.includes('+ Add snapshot'));
  assert.equal(markup.includes('3 max'), false);
  assert.equal(markup.includes('Top results'), false);
  const addButton = markup.match(/<button[^>]*>\+ Add snapshot<\/button>/)?.[0] ?? '';
  assert.ok(addButton.length > 0);
  assert.equal(addButton.includes('disabled'), false);
  const parsed = weekInputSchema.safeParse(serializeWeek(value.week.input));
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.results.length, 4);
});

test('Snapshots empty state and natural draft loading transition are available without preview switcher pills', () => {
  const value = presenter(assigned);
  value.week.input.results = [];
  const markup = renderToStaticMarkup(<JournalWeek presenter={value} />);
  assert.ok(markup.includes('0 snapshots'));
  assert.ok(markup.includes('No snapshots added yet. Draft from daily entries or click'));
  assert.ok(markup.includes('Draft week from daily entries'));
  assert.equal(markup.includes('Draft state preview'), false);
  assert.equal(markup.includes('Preview state'), false);
  for (const label of ['Has data', 'No data', 'Draft ready']) {
    assert.equal(markup.includes(label), false, label);
  }
  assert.ok(markup.includes('Drafting weekly recap from your daily entries...'));
});

test('Weekly draft points derive from saved daily entries and append without overwriting snapshots', () => {
  const records: JournalDay[] = [
    { key: '2026-12-22', revision: 2, createdAt: '2026-12-22T00:00:00.000Z', updatedAt: '2026-12-22T00:00:00.000Z',
      input: { ...newDay('2026-12-22', positions).input, position: assigned, done: 'Delivered fictional workflow', proof: 'Fictional doc' } },
    { key: '2026-12-21', revision: 1, createdAt: '2026-12-21T00:00:00.000Z', updatedAt: '2026-12-21T00:00:00.000Z',
      input: { ...newDay('2026-12-21', positions).input, position: assigned, done: 'Fixed fictional regression', proof: '' } },
    { key: '2026-12-23', revision: 1, createdAt: '2026-12-23T00:00:00.000Z', updatedAt: '2026-12-23T00:00:00.000Z',
      input: { ...newDay('2026-12-23', positions).input, position: assigned, done: '   ', proof: '' } },
  ];
  const points = draftWeekPoints(records, positions);
  assert.deepEqual(points.map(point => point.action), ['Fixed fictional regression', 'Delivered fictional workflow']);
  assert.equal(points[1].impact, '');
  assert.equal(points[1].proof, 'Fictional doc');
  const input = newWeek('2026-12-21', positions).input;
  input.results = [{ id: null, draftKey: 'existing', date: '2026-12-21', position: assigned,
    action: 'Existing snapshot', impact: 'Existing impact', proof: '', starred: true }];
  const merged = appendDraftPoints(input, points);
  assert.equal(merged.results.length, 3);
  assert.equal(merged.results[0].action, 'Existing snapshot');
  assert.equal(merged.results[1].action, 'Fixed fictional regression');
  assert.equal(input.results.length, 1);
  assert.equal(appendDraftPoints(merged, points), merged);
});

test('drafts inherit timeline position when saved position is unresolved', () => {
  const unresolvedDay = (date: string, done: string): JournalDay => ({
    key: date, revision: 1, createdAt: '2026-12-21T00:00:00.000Z', updatedAt: '2026-12-21T00:00:00.000Z',
    input: { date, position: undefined as any, promotionPoint: false, done, proof: '', blocker: '' },
  });
  const weekPoints = draftWeekPoints([unresolvedDay('2026-12-22', 'Did work')], positions);
  assert.deepEqual(weekPoints[0].position, assigned);

  const week = {
    key: '2026-12-21', revision: 1, createdAt: '2026-12-21T00:00:00.000Z', updatedAt: '2026-12-21T00:00:00.000Z',
    input: {
      ...newWeek('2026-12-21', positions).input, position: undefined as any,
      results: [{ id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', date: '2026-12-22', position: undefined as any, action: 'Shipped', impact: '', proof: '', starred: true }],
    },
  } as unknown as JournalWeek;
  const yearPoints = draftYearAchievements([week], { from: '2026-12-01', to: '2026-12-31', filter: 'all', positions });
  assert.deepEqual(yearPoints[0].position, assigned);
});

test('Week resolves missing attribution from its live timeline and only points to Year for actual gaps', () => {
  for (const position of [undefined, null]) {
    const value = presenter(position);
    const html = renderToStaticMarkup(<JournalWeek presenter={value} />);
    assert.ok(html.includes('Software Engineer II'));
    assert.equal(html.includes('Set position in Year'), false);
    value.timeline.positions = [];
    assert.ok(renderToStaticMarkup(<JournalWeek presenter={value} />).includes('Set position in Year'));
  }
});

test('Year follows the HTML section order and keeps only requested review-window controls', () => {
  const value = presenter(assigned);
  const markup = renderToStaticMarkup(<JournalReview presenter={value} />);
  const labels = ['Year-end summary header', 'Review period and position', 'Draft year from weekly recaps', 'Top achievements', 'Promotion readiness &amp; reflections', 'Meeting talking points', 'Last year history'];
  let previous = -1;
  for (const label of labels) {
    const index = markup.indexOf('aria-label="' + label + '"');
    assert.ok(index > previous, label + ' should appear in reference order');
    previous = index;
  }
  assert.equal(markup.includes('data-journal-path="from"'), false);
  assert.equal(markup.includes('data-journal-path="to"'), false);
  const header = markup.slice(markup.indexOf('aria-label="Year-end summary header"'), markup.indexOf('</section>'));
  assert.ok(header.includes('Save year summary'));
  assert.equal(markup.includes('Summary settings'), false);
  assert.equal(markup.includes('Save summary'), false);
  assert.equal(markup.includes('Load summary'), false);
});

test('Year renders the reference header, filter labels, source provenance, and natural draft loading state', () => {
  const value = presenter(assigned);
  value.timeline.positions = [{ ...positions[0], targetRole: 'Senior Software Engineer' }];
  value.review.input.currentRole = 'Software Engineer II';
  value.review.input.targetRole = 'Senior Software Engineer';
  value.review.input.from = '2026-01-01';
  value.review.input.to = '2026-12-31';
  value.review.input.achievements = [{
    id: null, draftKey: 'achievement-one', date: '2026-12-22', position: assigned,
    achievement: 'Fictional achievement', impact: 'Fictional impact', skill: '', source: 'Starred week 2026-12-21',
  }];
  const markup = renderToStaticMarkup(<JournalReview presenter={value} />);
  assert.ok(markup.includes('Year-end summary'));
  assert.ok(markup.includes('Software Engineer II'));
  assert.ok(markup.includes('Senior Software Engineer'));
  assert.ok(markup.includes('Managed in Review period and position'));
  assert.ok(markup.includes('Custom review window (any start and end date). Each entry uses the position active on its date.'));
  assert.ok(markup.includes('All positions (2026-01-01 – 2026-12-31)'));
  assert.ok(markup.includes('Draft year from weekly recaps'));
  assert.ok(markup.includes('Synthesize your weekly recaps into top achievements, proof, and next-level skills.'));
  assert.equal(markup.includes('AI drafting unavailable.'), false);
  assert.equal(markup.includes('Preview state'), false);
  for (const label of ['Has data', 'No data', 'Draft ready', 'Draft state preview']) {
    assert.equal(markup.includes(label), false, label);
  }
  assert.ok(markup.includes('Promotion readiness &amp; reflections'));
  assert.ok(markup.includes('Goals from last review'));
  assert.ok(markup.includes('Responsibilities at the next level'));
  assert.ok(markup.includes('Structured script for your promotion conversation'));
  assert.ok(markup.includes('Starred week 2026-12-21'));
  assert.ok(markup.includes('journal-success'));
  assert.ok(markup.includes('Drafting year-end summary from your weekly recaps...'));
});

test('Year draft proposals derive from saved starred recaps in the review window and append up to five slots', () => {
  const firstWeek = {
    key: '2026-12-21', revision: 1, createdAt: '2026-12-21T00:00:00.000Z', updatedAt: '2026-12-21T00:00:00.000Z',
    input: {
      ...newWeek('2026-12-21', positions).input, position: assigned,
      results: [
        { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', date: '2026-12-22', position: assigned, action: 'Fictional starred action', impact: 'Fictional impact', proof: 'Fictional proof', starred: true },
        { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', date: '2026-12-23', position: assigned, action: 'Fictional unstarred action', impact: '', proof: '', starred: false },
      ],
    },
  } satisfies JournalWeek;
  const secondWeek = {
    key: '2026-12-28', revision: 2, createdAt: '2026-12-28T00:00:00.000Z', updatedAt: '2026-12-28T00:00:00.000Z',
    input: {
      ...newWeek('2026-12-28', positions).input, position: null,
      results: [
        { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', date: '2026-12-29', position: null, action: 'Fictional unassigned action', impact: '', proof: '', starred: true },
      ],
    },
  } satisfies JournalWeek;
  const all = draftYearAchievements([secondWeek, firstWeek], { from: '2026-12-01', to: '2026-12-31', filter: 'all', positions });
  assert.deepEqual(all.map(point => point.achievement), ['Fictional starred action', 'Fictional unassigned action']);
  assert.equal(all[0].sourceWeek, '2026-12-21');
  assert.equal(all[0].impact, 'Fictional impact · Proof: Fictional proof');
  assert.equal(all[0].position?.id, assigned.id);
  assert.deepEqual(all[1].position, assigned);
  assert.deepEqual(draftYearAchievements([secondWeek, firstWeek], { from: '2026-12-01', to: '2026-12-31', filter: assigned.id, positions }).map(point => point.achievement), ['Fictional starred action', 'Fictional unassigned action']);
  assert.deepEqual(draftYearAchievements([secondWeek, firstWeek], { from: '2026-12-01', to: '2026-12-31', filter: 'all', positions }).filter(point => point.position === null).map(point => point.achievement), []);
  assert.equal(draftYearAchievements([firstWeek], { from: '2026-10-01', to: '2026-12-15', filter: 'all', positions }).length, 0);

  const base = newReview();
  base.input.from = '2026-01-01';
  base.input.to = '2026-12-31';
  base.input.achievements = [{
    id: null, draftKey: 'existing', date: '2026-12-01', position: null,
    achievement: 'Existing achievement', impact: '', skill: '', source: 'Starred week 2026-11-30',
  }];
  const proposals = Array.from({ length: 6 }, (_, index) => ({
    sourceKey: 'proposal-' + index, sourceWeek: '2026-12-21', date: '2026-12-22', position: assigned,
    achievement: 'Drafted achievement ' + (index + 1), impact: '', skill: '',
  }));
  const merged = appendDraftAchievements(base.input, proposals);
  assert.equal(merged.achievements.length, 5);
  assert.equal(merged.achievements[0].achievement, 'Existing achievement');
  assert.equal(merged.achievements[0].source, 'Starred week 2026-11-30');
  assert.equal(merged.achievements[1].achievement, 'Drafted achievement 1');
  assert.equal(merged.achievements[1].source, 'Starred week 2026-12-21');
  assert.equal(merged.achievements[4].achievement, 'Drafted achievement 4');
  assert.equal(appendDraftAchievements(merged, proposals), merged);
});

test('Last year history preview shows role-labeled achievement bullets and comparison goals', () => {
  const base = newReview().input;
  const record: JournalReview = {
    key: '66666666-6666-4666-8666-666666666666', revision: 1,
    createdAt: '2025-09-30T00:00:00.000Z', updatedAt: '2025-09-30T00:00:00.000Z',
    input: {
      ...base,
      from: '2024-10-01',
      to: '2025-09-30',
      currentRole: 'Software Engineer I',
      achievements: [{ id: null, date: '2025-03-01', position: assigned, achievement: 'Fictional shipped feature', impact: 'Fictional impact', skill: '' }],
      reflections: { ...base.reflections, nextGoals: 'Fictional goal for this year' },
    },
  };
  const markup = renderToStaticMarkup(<HistoryContent kind="review" record={record} full={false} />);
  assert.ok(markup.includes('Top achievements (Software Engineer I)'));
  assert.ok(markup.includes('Goals set for this year (compare with results)'));
  assert.ok(markup.includes('<ul'));
  assert.ok(markup.includes('<li'));
  assert.ok(markup.includes('Fictional shipped feature'));
  assert.ok(markup.includes('Fictional goal for this year'));
  assert.ok(markup.includes('Calibration notes'));
  assert.ok(markup.includes('No calibration notes recorded for this year.'));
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
  // unassigned position option removed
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

test('Day position inheritance follows timeline date edits without rewriting saved entries', () => {
  const date = '2026-12-28';
  const startsLater = [{ ...positions[0], start: '2026-12-29' }];
  const movedStart = [{ ...positions[0], start: date }];
  const record: JournalDay = { key: date, revision: 3, createdAt: date + 'T00:00:00.000Z', updatedAt: date + 'T00:00:00.000Z', input: { ...newDay(date, []).input, position: null, done: 'Saved daily work', proof: 'Saved proof', promotionPoint: true } };
  const before = JSON.stringify(record);
  assert.equal(resolveDayPosition(record.input!.position, date, startsLater), null);
  assert.deepEqual(resolveDayPosition(record.input!.position, date, movedStart), assigned);
  assert.equal(resolveDayPosition(record.input!.position, date, startsLater), null);
  const draft = savedDay(record, date, movedStart);
  assert.equal(draft.input.position, null);
  assert.equal(draft.baseline, JSON.stringify(draft.input));
  assert.equal(({ ...draft.input, done: 'Edited text' }).position, null);
  assert.equal(JSON.stringify(record), before);
});

test('Day inheritance is inclusive, leaves gaps and overlaps unresolved, and replaces stale hints', () => {
  const date = '2026-12-28';
  const endingToday = { ...positions[0], end: date };
  const other = { ...positions[0], id: '55555555-5555-4555-8555-555555555555', title: 'Other role' };
  assert.deepEqual(resolveDayPosition(null, date, [endingToday]), assigned);
  assert.equal(resolveDayPosition(null, '2026-12-29', [endingToday]), null);
  assert.equal(resolveDayPosition(null, date, [endingToday, other]), null);
  assert.equal(resolveDayPosition(null, date, []), null);
  assert.deepEqual(resolveDayPosition(assigned, date, [other]), { id: other.id, title: other.title });
});

test('Day re-renders an existing unassigned editor against the latest Year timeline', () => {
  const value = dayPresenter(null, '2026-12-28');
  const before = JSON.stringify(value.day);
  value.timeline = { revision: 1, positions: [{ ...positions[0], start: '2026-12-29' }] };
  assert.equal(renderToStaticMarkup(<JournalDay presenter={value} />).includes('Software Engineer II'), false);
  value.timeline = { revision: 2, positions: [{ ...positions[0], start: '2026-12-28' }] };
  const markup = renderToStaticMarkup(<JournalDay presenter={value} />);
  assert.ok(markup.includes('Software Engineer II'));
  assert.ok(markup.includes('Inherited from Year position timeline'));
  assert.equal(JSON.stringify(value.day), before);
});

test('review position controls use the compact layout while preserving timeline data', () => {
  const value = presenter(assigned);
  value.review.input.from = '2025-10-01';
  value.review.input.to = '2026-12-31';
  value.timeline.positions = [
    { ...positions[0], id: '77777777-7777-4777-8777-777777777777', title: 'Software Engineer I', start: '2025-10-01', end: '2026-05-31' },
    { ...positions[0], start: '2026-06-01' },
  ];
  const before = JSON.stringify({ review: value.review, timeline: value.timeline });
  const markup = renderToStaticMarkup(<JournalReview presenter={value} />);
  const start = markup.indexOf('aria-label="Review period and position"');
  const section = markup.slice(start, markup.indexOf('</section>', start));
  assert.ok(section.includes('journal-review-position'));
  assert.ok(section.includes('journal-review-filter-row'));
  assert.equal(section.includes('journal-grid-three'), false);
  assert.ok(section.includes('All positions (2025-10-01 – 2026-12-31)'));
  assert.ok(section.includes('Software Engineer I'));
  assert.ok(section.includes('2025-10-01 – 2026-05-31'));
  assert.ok(section.includes('Software Engineer II'));
  assert.ok(section.includes('2026-06-01 – Present'));
  assert.ok(section.includes('aria-label="Adjust Software Engineer II"'));
  assert.equal(JSON.stringify({ review: value.review, timeline: value.timeline }), before);
});
