import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveInterviewTime } from '../src/shared/time/interviewTime';
import { entryInput, interviewInput } from '../src/shared/contracts/activity';

const winter = {
  title: 'Technical interview', localDate: '2026-12-18', localTime: '14:30',
  timeZone: 'Europe/Berlin', utcOffset: '+01:00', status: 'scheduled' as const, notes: '',
};

test('interviews resolve an explicit timezone and offset to UTC', () => {
  assert.deepEqual(resolveInterviewTime(winter), { ok: true, startsAt: '2026-12-18T13:30:00.000Z' });
  assert.equal(interviewInput.safeParse(winter).success, true);
  assert.deepEqual(resolveInterviewTime({ ...winter, timeZone: 'Asia/Kathmandu', utcOffset: '+05:45' }), {
    ok: true, startsAt: '2026-12-18T08:45:00.000Z',
  });
});

test('nonexistent spring clock times and incorrect seasonal offsets are rejected', () => {
  for (const utcOffset of ['+01:00', '+02:00']) {
    assert.equal(resolveInterviewTime({ ...winter, localDate: '2026-03-29', localTime: '02:30', utcOffset }).ok, false);
  }
  assert.equal(resolveInterviewTime({ ...winter, localDate: '2026-07-01', utcOffset: '+01:00' }).ok, false);
});

test('the offset distinguishes the two occurrences of a repeated autumn clock hour', () => {
  const repeated = { ...winter, localDate: '2026-10-25', localTime: '02:30' };
  assert.deepEqual(resolveInterviewTime({ ...repeated, utcOffset: '+02:00' }), {
    ok: true, startsAt: '2026-10-25T00:30:00.000Z',
  });
  assert.deepEqual(resolveInterviewTime({ ...repeated, utcOffset: '+01:00' }), {
    ok: true, startsAt: '2026-10-25T01:30:00.000Z',
  });
});

test('invalid dates, zones, offsets, and metadata are rejected', () => {
  assert.equal(interviewInput.safeParse({ ...winter, localDate: '2026-02-30' }).success, false);
  assert.equal(interviewInput.safeParse({ ...winter, localTime: '24:30' }).success, false);
  assert.equal(interviewInput.safeParse({ ...winter, timeZone: 'Not/AZone' }).success, false);
  assert.equal(interviewInput.safeParse({ ...winter, utcOffset: '+14:30' }).success, false);
  assert.equal(interviewInput.safeParse({ ...winter, id: 'caller-controlled' }).success, false);
});

test('notes have no completion/date fields and follow-ups allow date-only values', () => {
  const note = { kind: 'note', title: 'Preparation', body: 'Tiếng Việt', dueDate: '', state: 'open' };
  assert.equal(entryInput.safeParse(note).success, true);
  assert.equal(entryInput.safeParse({ ...note, state: 'done' }).success, false);
  assert.equal(entryInput.safeParse({ ...note, dueDate: '2026-12-18' }).success, false);
  assert.equal(entryInput.safeParse({ ...note, kind: 'followUp', dueDate: '2026-12-18' }).success, true);
});

test('expanded UTC years and offset-only timezone identifiers are rejected', () => {
  assert.equal(resolveInterviewTime({
    ...winter, localDate: '9999-12-31', localTime: '23:30',
    timeZone: 'Atlantic/Cape_Verde', utcOffset: '-01:00',
  }).ok, false);
  assert.equal(resolveInterviewTime({ ...winter, timeZone: '+01:00' }).ok, false);
  assert.equal(resolveInterviewTime({ ...winter, timeZone: 'UTC', utcOffset: '+00:00' }).ok, true);
});
