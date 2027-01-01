import { tailorAnswerRequest } from '../src/shared/contracts/questionBank';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { isAiConnectionReady } from '../src/renderer/features/settings/models/aiConnection';
import { AiDisconnectedBanner } from '../src/renderer/features/settings/views/AiDisconnectedBanner';
import { emptyApplication, type Application } from '../src/shared/contracts/application';
import { emptyInterview, getInterviewInput, interviewFields, type Interview } from '../src/shared/contracts/activity';
import { builtinInterviewQuestions } from '../src/shared/contracts/interviewPrep';
import {
  buildQuestionOptions,
  resolveMockFramework,
  resolveMockTailorSource,
  resolveNextQuestionTarget,
} from '../src/renderer/features/interview/models/interviewWorkspace';
import { MockInterviewPanel } from '../src/renderer/features/interview/views/MockInterviewPanel';
import type { InterviewWorkspacePresenter } from '../src/renderer/features/interview/presenters/useInterviewWorkspacePresenter';
import type { MockPrepPresenter } from '../src/renderer/features/interview/presenters/useMockPrepPresenter';
import { appointmentOffsets } from '../src/renderer/features/interview/views/ScheduleInterviewDialog';
import { roundAppointment } from '../src/renderer/features/interview/views/InterviewRoundProgress';
const noAction = (): void => {};
const application: Application = { ...emptyApplication(), id: '11111111-1111-4111-8111-111111111111', position: 'Engineer', company: 'Example', status: 'Interview', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
function markup(
  master: string,
  mockOverrides: Record<string, unknown> = {},
  workspaceOverrides: Record<string, unknown> = {},
): string {
  const selected = { ...builtinInterviewQuestions[0], source: 'builtin', key: 'builtin:' + builtinInterviewQuestions[0].id };
  const workspace = {
    activeRound: 'HR',
    isBusy: false,
    selectedQuestion: selected,
    selectedQuestionKey: selected.key,
    questionOptions: [selected],
    questionsLoading: false,
    questionsLoadError: '',
    answerHasSavedRecord: false,
    ...workspaceOverrides,
  } as unknown as InterviewWorkspacePresenter;
  const mock = {
    ready: true,
    busy: false,
    loading: false,
    error: '',
    notice: '',
    consentOpen: false,
    replaceOpen: false,
    framework: 'Auto',
    draftText: 'My talking points',
    tailoredText: 'Role answer',
    variant: null,
    dirty: false,
    savedAt: '',
    mockSaved: false,
    positionSaved: false,
    questionSummary: { masterAnswer: master ? { content: master } : null },
    aiConnected: false,
    change: noAction,
    ...mockOverrides,
  } as unknown as MockPrepPresenter;
  return renderToStaticMarkup(<MockInterviewPanel application={application} workspace={workspace} mock={mock} isDisabled={false} nextQuestionRef={{ current: null }} onNextQuestion={noAction} onUseMaster={noAction} onLoadVariant={noAction} />);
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
  assert.ok(html.includes('Step: HR'));
  assert.ok(html.includes('mock-step-pill'));
  assert.ok(html.includes('mock-success-badge'));
  assert.ok(html.includes('>Saved</span>'));
  assert.ok(html.includes('Next question →'));
  assert.match(html, /<button type="button">Next question →<\/button>/);
  assert.ok(html.includes('mock-draft-textarea'));
  assert.ok(html.includes('mock-tailored-textarea'));
  assert.ok(html.includes('mock-ai-action'));
  assert.ok(html.includes('Auto uses PREP for HR, STAR-L for Behavioral, and CAR for Technical'));
  assert.equal(html.includes('Add personal question'), false);
  assert.equal(html.includes('mock-question-picker'), false);
  assert.equal(html.includes('Question</label>'), false);
});
test('mock prep shows mock-only and position save status separately', () => {
  const html = markup('Reusable master answer', {
    mockSaved: true,
    positionSaved: true,
  });
  assert.ok(html.includes('Saved (mock only)'));
  assert.ok(html.includes('Saved for position'));
});
test('missing master answer is an explicit empty state', () => {
  const html = markup('');
  assert.ok(html.includes('No master answer saved yet'));
  assert.ok(html.includes('rough thoughts on the right'));
  assert.ok(html.includes('mock-master-empty'));
  assert.ok(html.includes('>Empty</span>'));
  assert.equal(html.includes('Use master in draft'), false);
  assert.equal(html.includes('mock-success-badge'), false);
});
test('mock auto framework mapping, master fallback, and next-question round cycling', () => {
  assert.equal(resolveMockFramework('Auto', 'HR'), 'PREP');
  assert.equal(resolveMockFramework('Auto', 'Behavioral'), 'STAR-L');
  assert.equal(resolveMockFramework('Auto', 'Technical'), 'CAR');
  assert.equal(resolveMockFramework('STAR', 'HR'), 'STAR');
  assert.equal(resolveMockTailorSource('Draft', 'Master'), 'Draft');
  assert.equal(resolveMockTailorSource('   ', 'Master'), 'Master');
  assert.equal(resolveMockTailorSource('   ', '   '), '');

  const optionsForRound = (round: 'HR' | 'Behavioral' | 'Technical') => buildQuestionOptions(round, []);
  const hr = optionsForRound('HR');
  const behavioral = optionsForRound('Behavioral');
  const technical = optionsForRound('Technical');
  assert.ok(hr.length >= 2 && behavioral.length >= 2 && technical.length >= 2);
  assert.deepEqual(
    resolveNextQuestionTarget('HR', hr, hr[0].key, optionsForRound, () => undefined),
    { round: 'HR', key: hr[1].key, changesRound: false },
  );
  assert.deepEqual(
    resolveNextQuestionTarget('HR', hr, hr[hr.length - 1].key, optionsForRound, () => undefined),
    { round: 'Behavioral', key: behavioral[0].key, changesRound: true },
  );
  assert.deepEqual(
    resolveNextQuestionTarget('Technical', technical, technical[technical.length - 1].key, optionsForRound, () => undefined),
    { round: 'HR', key: hr[0].key, changesRound: true },
  );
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

test('AI features show the disconnected banner only when no AI connection is ready', () => {
  const disconnected = markup('Reusable master answer');
  assert.ok(disconnected.includes('AI is disconnected'));
  assert.ok(disconnected.includes('Configure and activate a model in Settings'));

  const connected = markup('Reusable master answer', { aiConnected: true });
  assert.equal(connected.includes('AI is disconnected'), false);

  const banner = renderToStaticMarkup(<AiDisconnectedBanner />);
  assert.ok(banner.includes('role="note"'));
  assert.ok(banner.includes('AI is disconnected'));

  const questionBankPage = readFileSync('src/renderer/features/questionBank/views/QuestionBankPage.tsx', 'utf8');
  assert.ok(questionBankPage.includes('presenter.aiConnected !== true && <AiDisconnectedBanner />'));

  const questionBankPresenter = readFileSync('src/renderer/features/questionBank/presenters/useQuestionBankPresenter.ts', 'utf8');
  assert.ok(questionBankPresenter.includes('const aiConnected = isAiConnectionChecked ? isAiConnectionReady(aiSnapshot) : null;'));

  const mockPresenter = readFileSync('src/renderer/features/interview/presenters/useMockPrepPresenter.ts', 'utf8');
  assert.ok(mockPresenter.includes('setAiConnected(result.ok ? isAiConnectionReady(result.data) : false)'));

  const cloud = {
    id: '11111111-1111-4111-8111-111111111111',
    kind: 'cloud' as const,
    provider: 'openai' as const,
    model: 'gpt-test',
  };
  const snapshot = {
    revision: application.id,
    configurations: [cloud],
    activeId: cloud.id,
    credentials: { [cloud.id]: true },
    testedAt: {},
    protectionAvailable: true,
    demoMode: false,
  };
  assert.equal(isAiConnectionReady(snapshot), true);
  assert.equal(isAiConnectionReady({ ...snapshot, activeId: null }), false);
  assert.equal(isAiConnectionReady({ ...snapshot, credentials: {} }), false);
  assert.equal(isAiConnectionReady({ ...snapshot, protectionAvailable: false }), false);
  assert.equal(isAiConnectionReady({ ...snapshot, demoMode: true }), false);
  assert.equal(isAiConnectionReady(null), false);

  const local = {
    id: '22222222-2222-4222-8222-222222222222',
    kind: 'local' as const,
    runtime: 'Ollama' as const,
    model: 'llama-test',
    baseUrl: 'http://localhost:11434/v1',
    requiresToken: false,
  };
  const localSnapshot = {
    ...snapshot,
    configurations: [local],
    activeId: local.id,
    credentials: { [local.id]: false },
  };
  assert.equal(isAiConnectionReady(localSnapshot), true);
  assert.equal(isAiConnectionReady({ ...localSnapshot, configurations: [{ ...local, requiresToken: true }] }), false);
});

test('AI tailoring requires the reviewed context and settings revision', () => {
  const request = { applicationId: application.id, round: 'HR', source: 'builtin', questionId: builtinInterviewQuestions[0].id, answerText: 'Saved answer', framework: 'Auto', includePosition: true, includeRequirements: false, includeJobDescription: false, consentConfirmed: true };
  const missingPreview = tailorAnswerRequest.safeParse(request);
  assert.ok(!missingPreview.success && missingPreview.error.issues.some(issue => issue.path.join('.') === 'previewContext'));
  const missingRevision = tailorAnswerRequest.safeParse({ ...request, previewContext: { configuration: {}, questionPrompt: 'Question', position: '', positionRequirement: '', jobDescription: '' } });
  assert.ok(!missingRevision.success && missingRevision.error.issues.some(issue => issue.path.join('.') === 'previewContext.settingsRevision'));
});
