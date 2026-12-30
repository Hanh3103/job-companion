import { tailorAnswerRequest } from '../src/shared/contracts/questionBank';
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { emptyApplication, type Application } from '../src/shared/contracts/application';
import { emptyInterview, getInterviewInput, interviewFields, type Interview } from '../src/shared/contracts/activity';
import { builtinInterviewQuestions } from '../src/shared/contracts/interviewPrep';
import { MockInterviewPanel } from '../src/renderer/features/interview/views/MockInterviewPanel';
import type { InterviewWorkspacePresenter } from '../src/renderer/features/interview/presenters/useInterviewWorkspacePresenter';
import type { MockPrepPresenter } from '../src/renderer/features/interview/presenters/useMockPrepPresenter';
import { appointmentOffsets } from '../src/renderer/features/interview/views/ScheduleInterviewDialog';
import { roundAppointment } from '../src/renderer/features/interview/views/InterviewRoundProgress';
const noAction = (): void => {};
const application: Application = { ...emptyApplication(), id: '11111111-1111-4111-8111-111111111111', position: 'Engineer', company: 'Example', status: 'Interview', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
function markup(master: string): string {
  const selected = { ...builtinInterviewQuestions[0], source: 'builtin', key: 'builtin:' + builtinInterviewQuestions[0].id };
  const workspace = { activeRound: 'HR', isBusy: false, selectedQuestion: selected, selectedQuestionKey: selected.key, questionOptions: [selected], questionsLoading: false, questionsLoadError: '', answerHasSavedRecord: false } as unknown as InterviewWorkspacePresenter;
  const mock = { ready: true, busy: false, loading: false, error: '', notice: '', consentOpen: false, replaceOpen: false, framework: 'Auto', draftText: 'My talking points', tailoredText: 'Role answer', variant: null, dirty: false, savedAt: '', questionSummary: { masterAnswer: master ? { content: master } : null }, change: noAction } as unknown as MockPrepPresenter;
  return renderToStaticMarkup(<MockInterviewPanel application={application} workspace={workspace} mock={mock} isDisabled={false} selectorRef={{ current: null }} addQuestionRef={{ current: null }} onSelectQuestion={noAction} onNextQuestion={noAction} onUseMaster={noAction} onLoadVariant={noAction} />);
}
test('mock prep displays the Question Bank master and distinct save actions', () => {
  const html = markup('Reusable master answer');
  assert.ok(html.includes('Reusable master answer'));
  assert.ok(html.includes('Use master in draft'));
  assert.ok(html.includes('Save for this mock interview only'));
  assert.ok(html.includes('Save tailored answer'));
  assert.ok(html.includes('rows="4"'));
  assert.ok(html.includes('rows="5"'));
  assert.ok(html.includes('STAR-L'));
  assert.ok(html.includes('Metrics &amp; scale heavy'));
  assert.equal(html.includes('Add personal question'), false);
});
test('missing master answer is an explicit empty state', () => {
  const html = markup('');
  assert.ok(html.includes('No master answer saved yet'));
  assert.equal(html.includes('Use master in draft'), false);
});
test('appointment location is optional for old records and retained for new input', () => {
  const input = { ...emptyInterview(), title: 'Technical interview', localDate: '2026-12-30', localTime: '10:00', timeZone: 'UTC', utcOffset: '+00:00' };
  assert.equal(interviewFields.parse(input).location, undefined);
  assert.equal(interviewFields.parse({ ...input, location: 'Meeting room A' }).location, 'Meeting room A');
  const record: Interview = { ...input, location: 'https://example.com/meeting', id: '22222222-2222-4222-8222-222222222222', applicationId: application.id, startsAt: '2026-12-30T10:00:00.000Z', createdAt: application.createdAt, updatedAt: application.updatedAt };
  assert.equal(getInterviewInput(record).location, record.location);
});
test('appointment offsets reject skipped time and expose both repeated-hour choices', () => {
  assert.deepEqual(appointmentOffsets('2026-03-29', '02:30', 'Europe/Berlin'), []);
  assert.deepEqual(appointmentOffsets('2026-10-25', '02:30', 'Europe/Berlin'), ['+01:00', '+02:00']);
  assert.deepEqual(appointmentOffsets('2026-12-30', '10:00', 'UTC'), ['+00:00']);
});
test('round appointment picks upcoming scheduled records and never canceled history', () => {
  const first: Interview = { ...emptyInterview(), id: 'a', applicationId: application.id, title: 'HR', round: 'HR', startsAt: '2026-12-31T10:00:00.000Z', createdAt: application.createdAt, updatedAt: application.updatedAt };
  const canceled: Interview = { ...first, id: 'canceled', status: 'canceled', startsAt: '2026-12-30T12:00:00.000Z' };
  const later: Interview = { ...first, id: 'later', startsAt: '2027-01-02T10:00:00.000Z' };
  assert.equal(roundAppointment([later, canceled, first], 'HR', '2026-12-30T00:00:00.000Z')?.id, 'a');
  assert.equal(roundAppointment([canceled], 'HR', '2026-12-30T00:00:00.000Z'), null);
});

test('AI tailoring requires the reviewed context and settings revision', () => {
  const request = { applicationId: application.id, round: 'HR', source: 'builtin', questionId: builtinInterviewQuestions[0].id, answerText: 'Saved answer', framework: 'Auto', includePosition: true, includeRequirements: false, includeJobDescription: false, consentConfirmed: true };
  const missingPreview = tailorAnswerRequest.safeParse(request);
  assert.ok(!missingPreview.success && missingPreview.error.issues.some(issue => issue.path.join('.') === 'previewContext'));
  const missingRevision = tailorAnswerRequest.safeParse({ ...request, previewContext: { configuration: {}, questionPrompt: 'Question', position: '', positionRequirement: '', jobDescription: '' } });
  assert.ok(!missingRevision.success && missingRevision.error.issues.some(issue => issue.path.join('.') === 'previewContext.settingsRevision'));
});
