import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { renderToStaticMarkup } from 'react-dom/server';
import { openDatabase } from '../src/main/infrastructure/database/openDatabase';
import { JournalRepository } from '../src/main/features/journal/journalRepository';
import { JournalService } from '../src/main/features/journal/journalService';
import { journalSources } from '../src/main/features/journal/journalSources';
import { addJournalDays } from '../src/shared/contracts/journalCalendar';
import { journalWeekPositionLabel, resolveJournalPosition, resolveJournalEvidencePosition } from '../src/shared/contracts/journalPositions';
import { reviewInputSchema, weekInputSchema, type JournalPosition, type JournalDay, type JournalWeek, type JournalReview } from '../src/shared/contracts/journal';
import { newDay, newWeek, newReview, draftWeekPoints, draftYearAchievements, appendDraftPoints, appendDraftAchievements, serializeWeek, serializeReview } from '../src/renderer/features/journal/models/journalDrafts';
import { JournalWeek as WeekView } from '../src/renderer/features/journal/views/JournalWeek';
import { JournalReview as YearView } from '../src/renderer/features/journal/views/JournalReview';
import { HistoryContent } from '../src/renderer/features/journal/views/JournalControls';
import type { JournalPresenter } from '../src/renderer/features/journal/presenters/useJournalPresenter';

const timestamp = '2026-06-05T12:00:00.000Z';
const monday = '2026-06-01';
const wednesday = '2026-06-03';
const friday = '2026-06-05';
const previous: JournalPosition = { id: '11111111-1111-4111-8111-111111111111', title: 'Software Engineer I', start: '2026-05-01', end: '2026-06-02', targetRole: 'Software Engineer II', createdAt: timestamp, updatedAt: timestamp };
const promoted: JournalPosition = { ...previous, id: '22222222-2222-4222-8222-222222222222', title: 'Software Engineer II', start: wednesday, end: null, targetRole: 'Senior Engineer' };
const positions = [previous, promoted];
const assignment = (position: JournalPosition) => ({ id: position.id, title: position.title });
const days: JournalDay[] = Array.from({ length: 5 }, (_, index) => {
  const date = addJournalDays(monday, index);
  return { key: date, revision: 1, createdAt: timestamp, updatedAt: timestamp,
    input: { ...newDay(date, positions).input, position: resolveJournalPosition(date, positions), done: 'Delivered work on ' + date, proof: 'Proof for ' + date } };
});

function starredWeek(): JournalWeek {
  const draft = appendDraftPoints(newWeek(monday, positions).input, draftWeekPoints(days, positions), positions);
  return { key: monday, revision: 1, createdAt: timestamp, updatedAt: timestamp,
    input: weekInputSchema.parse(serializeWeek({ ...draft, results: draft.results.map(result => ({ ...result, starred: true })) })) };
}

test('inclusive daily dates produce a Wednesday transition without changing prior evidence', () => {
  const before = JSON.stringify(days);
  assert.equal(resolveJournalPosition(previous.end!, positions)?.id, previous.id);
  assert.equal(resolveJournalPosition(promoted.start, positions, assignment(previous))?.id, promoted.id);
  assert.deepEqual(days.map(day => newDay(day.input!.date, positions).input.position?.id), [previous.id, previous.id, promoted.id, promoted.id, promoted.id]);
  assert.equal(journalWeekPositionLabel(monday, positions), 'Software Engineer I → Software Engineer II (from Wed)');
  assert.equal(journalWeekPositionLabel('2026-06-08', positions), promoted.title);
  assert.equal(journalWeekPositionLabel(monday, []), 'Set position in Year');
  assert.equal(JSON.stringify(days), before);
});

test('Week drafts retain each source entry date and position, and Year drafts split the same saved week', () => {
  const points = draftWeekPoints(days, positions);
  assert.deepEqual(points.map(point => point.position?.id), [previous.id, previous.id, promoted.id, promoted.id, promoted.id]);
  const mismatchedKey = { ...days[0], key: wednesday };
  assert.equal(draftWeekPoints([mismatchedKey], positions)[0].date, monday);
  const record = starredWeek();
  const before = JSON.stringify(record);
  const oldPoints = draftYearAchievements([record], { from: monday, to: friday, filter: previous.id, positions });
  const newPoints = draftYearAchievements([record], { from: monday, to: friday, filter: promoted.id, positions });
  assert.deepEqual(oldPoints.map(point => point.date), [monday, '2026-06-02']);
  assert.deepEqual(newPoints.map(point => point.date), [wednesday, '2026-06-04', friday]);
  const narrow = draftYearAchievements([record], { from: '2026-06-02', to: wednesday, filter: 'all', positions });
  assert.deepEqual(narrow.map(point => point.position?.id), [previous.id, promoted.id]);
  const applied = appendDraftAchievements(newReview().input, [...oldPoints, ...newPoints], 5, positions);
  assert.deepEqual(applied.achievements.map(item => item.position?.id), [previous.id, previous.id, promoted.id, promoted.id, promoted.id]);
  assert.equal(appendDraftAchievements(applied, [...oldPoints, ...newPoints], 10, positions), applied);
  assert.equal(JSON.stringify(record), before);
});

test('only explicit evidence overrides bypass their dates, and Year application retains the marker', () => {
  const record = starredWeek();
  const item = record.input!.results[0];
  const chosen = { ...item, position: assignment(promoted), positionOverride: true };
  assert.equal(resolveJournalEvidencePosition({ ...chosen, positionOverride: undefined }, positions)?.id, previous.id);
  assert.equal(resolveJournalEvidencePosition(chosen, positions)?.id, promoted.id);
  assert.equal(resolveJournalEvidencePosition(chosen, [{ ...promoted, title: 'Renamed role' }])?.title, 'Renamed role');
  assert.deepEqual(resolveJournalEvidencePosition(chosen, []), chosen.position);
  record.input!.results[0] = chosen;
  const heldWeek = { ...record.input!, results: record.input!.results.map((result, index) => ({ ...result, draftKey: 'held-' + index })) };
  assert.equal(appendDraftPoints(heldWeek, draftWeekPoints(days, positions), positions), heldWeek);
  const points = draftYearAchievements([record], { from: monday, to: friday, filter: promoted.id, positions });
  assert.equal(points.length, 4);
  assert.equal(points.find(point => point.date === monday)?.positionOverride, true);
  const applied = appendDraftAchievements(newReview().input, points, 5, positions);
  assert.equal(applied.achievements.find(achievement => achievement.date === monday)?.positionOverride, true);
  assert.equal(appendDraftAchievements(applied, points, 10, positions), applied);
  const automaticMonday = draftYearAchievements([starredWeek()], { from: monday, to: friday, filter: previous.id, positions }).filter(point => point.date === monday);
  assert.equal(appendDraftAchievements(applied, automaticMonday, 10, positions), applied);
});

test('Week badge and Year achievement/history labels use the same split and override attribution', () => {
  const week = newWeek(monday, positions);
  const review = newReview();
  review.input.from = monday; review.input.to = friday;
  review.input.achievements = [
    { id: null, draftKey: 'old', date: monday, position: assignment(promoted), achievement: 'Monday automatic evidence', impact: '', skill: '' },
    { id: null, draftKey: 'new', date: wednesday, position: assignment(previous), achievement: 'Wednesday automatic evidence', impact: '', skill: '' },
    { id: null, draftKey: 'override', date: monday, position: assignment(promoted), positionOverride: true, achievement: 'Monday explicitly reassigned evidence', impact: '', skill: '' },
  ];
  review.baseline = JSON.stringify(review.input);
  const before = JSON.stringify({ week, review });
  const noop = () => {};
  const presenter = { week, review, timeline: { revision: 2, positions }, tab: 'review', reviewEpoch: 0, refresh: 0, fieldErrors: {}, editWeek: noop, editReview: noop, navigate: noop, save: async () => true } as unknown as JournalPresenter;
  assert.ok(renderToStaticMarkup(<WeekView presenter={presenter} />).includes('Software Engineer I → Software Engineer II (from Wed)'));
  const html = renderToStaticMarkup(<YearView presenter={presenter} />);
  const articles = [...html.matchAll(/<article\b[^>]*>[\s\S]*?<\/article>/g)].map(match => match[0]);
  assert.match(articles.find(article => article.includes('Monday automatic evidence'))!, /^<article hidden=""/);
  assert.doesNotMatch(articles.find(article => article.includes('Wednesday automatic evidence'))!, /^<article hidden=""/);
  assert.doesNotMatch(articles.find(article => article.includes('Monday explicitly reassigned evidence'))!, /^<article hidden=""/);
  const record: JournalReview = { key: previous.id, revision: 1, createdAt: timestamp, updatedAt: timestamp, input: reviewInputSchema.parse(serializeReview(review.input)) };
  const history = renderToStaticMarkup(<HistoryContent kind="review" record={record} positions={positions} />);
  assert.match(history, /Monday explicitly reassigned evidence[\s\S]*?Software Engineer II/);
  assert.equal(JSON.stringify({ week, review }), before);
});

test('override save/reload, Year inventory, Year apply/save, and Automatic reset agree without rewriting Days', () => {
  const db = openDatabase(':memory:');
  const repository = new JournalRepository(db, () => timestamp);
  const service = new JournalService(repository);
  const createPosition = (title: string, start: string, expectedRevision: number) => service.confirmPosition({ operationId: randomUUID(), token: service.previewPosition({ input: { title, start, targetRole: '' }, closeId: null, expectedRevision }).token });
  try {
    const oldRole = createPosition(previous.title, previous.start, 0);
    for (const date of [monday, '2026-06-02']) service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: { ...days[0].input!, date, position: null, done: 'Saved ' + date } });
    const unchangedDays = [repository.get('day', monday), repository.get('day', '2026-06-02')];
    const newRole = createPosition(promoted.title, wednesday, 1);
    assert.equal(repository.positions().positions.find(position => position.id === oldRole.key)?.end, '2026-06-02');
    for (const date of [wednesday, '2026-06-04', friday]) service.saveDay({ operationId: randomUUID(), expectedRevision: 0, input: { ...days[0].input!, date, position: null, done: 'Saved ' + date } });
    const timeline = repository.positions().positions;
    const savedDays = days.map(day => repository.get('day', day.key) as JournalDay);
    const draft = appendDraftPoints(newWeek(monday, timeline).input, draftWeekPoints(savedDays, timeline), timeline);
    const input = weekInputSchema.parse(serializeWeek({ ...draft, results: draft.results.map(result => ({ ...result, starred: true })) }));
    service.saveWeek({ operationId: randomUUID(), expectedRevision: 0, input });
    let saved = repository.get('week', monday) as JournalWeek;
    const counts = (filter: string) => journalSources(repository, { kind: 'review', from: monday, to: friday, filter });
    assert.equal(counts(oldRole.key).items, 2); assert.equal(counts(newRole.key).items, 3);
    const chosen = timeline.find(position => position.id === newRole.key)!;
    service.saveWeek({ operationId: randomUUID(), expectedRevision: saved.revision, input: { ...saved.input!, results: saved.input!.results.map(result => result.date === monday ? { ...result, position: assignment(chosen), positionOverride: true } : result) } });
    saved = repository.get('week', monday) as JournalWeek;
    assert.equal(saved.input!.results[0].positionOverride, true);
    assert.equal(counts(oldRole.key).items, 1); assert.equal(counts(newRole.key).items, 4);
    assert.equal(counts(newRole.key).revisions.find(item => item.date === monday)?.position?.id, newRole.key);
    const points = draftYearAchievements([saved], { from: monday, to: friday, filter: newRole.key, positions: timeline });
    assert.equal(points.length, counts(newRole.key).items);
    const review = appendDraftAchievements({ ...newReview().input, from: monday, to: friday }, points, 5, timeline);
    const receipt = service.saveReview({ operationId: randomUUID(), expectedRevision: 0, key: null, input: reviewInputSchema.parse(serializeReview(review)) });
    let savedReview = repository.get('review', receipt.key) as JournalReview;
    assert.equal(savedReview.input!.achievements.find(item => item.date === monday)?.positionOverride, true);
    assert.equal(savedReview.input!.achievements.find(item => item.date === monday)?.position?.id, newRole.key);
    const beforeRename = JSON.stringify({ saved, savedReview });
    service.updatePosition({ operationId: randomUUID(), expectedRevision: 2, id: newRole.key, input: { title: 'Renamed Engineer II', start: wednesday, end: null, targetRole: '' } });
    assert.equal(resolveJournalEvidencePosition(saved.input!.results[0], repository.positions().positions)?.title, 'Renamed Engineer II');
    assert.equal(JSON.stringify({ saved: repository.get('week', monday), savedReview: repository.get('review', receipt.key) }), beforeRename);
    // The assignment is deliberately left unchanged: clearing the flag alone must bypass the old audit-preservation shortcut.
    service.saveWeek({ operationId: randomUUID(), expectedRevision: saved.revision, input: { ...saved.input!, results: saved.input!.results.map(result => result.date === monday ? { ...result, positionOverride: false } : result) } });
    saved = repository.get('week', monday) as JournalWeek;
    assert.equal(saved.input!.results[0].position?.id, oldRole.key);
    assert.ok(!saved.input!.results[0].positionOverride);
    assert.equal(counts(oldRole.key).items, 2); assert.equal(counts(newRole.key).items, 3);
    service.saveReview({ operationId: randomUUID(), expectedRevision: savedReview.revision, key: receipt.key, input: { ...savedReview.input!, achievements: savedReview.input!.achievements.map(item => item.date === monday ? { ...item, positionOverride: false } : item) } });
    savedReview = repository.get('review', receipt.key) as JournalReview;
    assert.equal(savedReview.input!.achievements.find(item => item.date === monday)?.position?.id, oldRole.key);
    assert.deepEqual([repository.get('day', monday), repository.get('day', '2026-06-02')], unchangedDays);
    const beforeInvalid = repository.get('week', monday);
    assert.throws(() => service.saveWeek({ operationId: randomUUID(), expectedRevision: saved.revision, input: { ...saved.input!, results: saved.input!.results.map(result => result.date === monday ? { ...result, positionOverride: true, position: { id: '99999999-9999-4999-8999-999999999999', title: 'Not saved' } } : result) } }), /saved position/);
    assert.deepEqual(repository.get('week', monday), beforeInvalid);
  } finally { db.close(); }
});
