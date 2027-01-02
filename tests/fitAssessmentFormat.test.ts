import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFitAssessmentOutput } from '../src/main/features/cv/fitAssessmentFormat';
import { fitAssessmentModelOutput } from '../src/shared/contracts/resumeAi';
const assessment = {
  status: 'assessed',
  categories: [
    { label: 'TypeScript', score: 80, rationale: 'TypeScript evidence.' },
    { label: 'Testing', score: 70, rationale: 'Testing evidence.' },
    { label: 'Reliability', score: 60, rationale: 'Reliability evidence.' },
  ],
  strengths: [{ summary: 'TypeScript work', resumeExcerpt: 'Built TypeScript services', jobExcerpt: 'TypeScript' }],
  gaps: [{ summary: 'Testing needs more evidence', jobExcerpt: 'testing' }],
};
function parsed(value: unknown) { return parseFitAssessmentOutput(JSON.stringify(value)); }
test('fit normalization accepts canonical responses, fences, prose, and one-level wrappers', () => {
  assert.deepEqual(parsed(assessment), { status: 'ok', data: assessment });
  for (const wrapper of ['fitAssessment', 'fit_assessment', 'assessment', 'result', 'data']) {
    assert.deepEqual(parsed({ [wrapper]: assessment }), { status: 'ok', data: assessment });
  }
  for (const raw of ['```json\n' + JSON.stringify(assessment) + '\n```', 'Here is the assessment:\n' + JSON.stringify(assessment)]) {
    assert.deepEqual(parseFitAssessmentOutput(raw), { status: 'ok', data: assessment });
  }
  assert.deepEqual(parsed({ status: 'insufficient', reason: 'Insufficient job detail.' }), { status: 'ok', data: { status: 'insufficient', reason: 'Insufficient job detail.' } });
});
test('fit normalization repairs aliases and integer strings without changing strict model contracts', () => {
  const drift = {
    categories: assessment.categories.map(c => ({ name: c.label, score: String(c.score), explanation: c.rationale })),
    matched_strengths: assessment.strengths.map(c => ({ description: c.summary, resume_excerpt: c.resumeExcerpt, job_excerpt: c.jobExcerpt })),
    gaps_to_address: assessment.gaps.map(c => ({ detail: c.summary, job_excerpt: c.jobExcerpt })),
    overall_score: 99,
  };
  assert.deepEqual(parsed(drift), { status: 'ok', data: assessment });
  assert.deepEqual(parsed({ ...assessment, status: ' ASSESSED ', overallScore: 99 }), { status: 'ok', data: assessment });
  assert.equal(fitAssessmentModelOutput.safeParse(drift).success, false);
  assert.equal(fitAssessmentModelOutput.safeParse({ ...assessment, overallScore: 99 }).success, false);
});
test('fit normalization never fills missing categories, findings, evidence, or invalid scores', () => {
  const { strengths, ...withoutStrengths } = assessment;
  const { gaps, ...withoutGaps } = assessment;
  void strengths; void gaps;
  const invalid: unknown[] = [withoutStrengths, withoutGaps,
    { ...assessment, categories: assessment.categories.slice(0, 2) },
    { ...assessment, strengths: [{ summary: 'Missing excerpts' }] },
    { ...assessment, gaps: [{ summary: 'Missing excerpt' }] },
    { ...assessment, categories: assessment.categories.map(c => ({ ...c, score: '<integer 0–100>' })) },
  ];
  for (const score of [-1, 101, 80.5, '80.5', '80%', '', null]) {
    invalid.push({ ...assessment, categories: [{ ...assessment.categories[0], score }, ...assessment.categories.slice(1)] });
  }
  for (const value of invalid) assert.equal(parsed(value).status, 'invalid-format');
  assert.equal(parseFitAssessmentOutput('not JSON').status, 'invalid-json');
});
test('fit normalization rejects conflicting aliases, arrays, nested wrappers, and competing responses', () => {
  for (const value of [
    [assessment], { result: assessment, data: assessment }, { result: assessment, note: 'extra' },
    { result: { data: assessment } }, { ...assessment, matchedStrengths: [] },
    { ...assessment, categories: [{ ...assessment.categories[0], name: 'Different category' }, ...assessment.categories.slice(1)] },
  ]) assert.equal(parsed(value).status, 'invalid-format');
  assert.equal(parseFitAssessmentOutput('```json\n' + JSON.stringify([assessment]) + '\n```').status, 'invalid-format');
  const different = { ...assessment, categories: assessment.categories.map(c => ({ ...c, score: 1 })) };
  assert.equal(parseFitAssessmentOutput(JSON.stringify(assessment) + '\n' + JSON.stringify(different)).status, 'invalid-format');
  assert.deepEqual(parseFitAssessmentOutput(JSON.stringify(assessment) + '\n' + JSON.stringify(assessment)), { status: 'ok', data: assessment });
});
test('fit normalization rejects duplicate JSON keys, including escaped names', () => {
  const raw = JSON.stringify(assessment);
  assert.equal(parseFitAssessmentOutput(raw.replace('"score":80', '"score":80,"score":81')).status, 'invalid-format');
  assert.equal(parseFitAssessmentOutput(raw.replace('"score":80', '"score":80,"\\u0073core":81')).status, 'invalid-format');
  assert.equal(parseFitAssessmentOutput('{"result":' + raw + ',"result":' + raw + '}').status, 'invalid-format');
});

test('fit recovery ignores unrelated JSON notes and parses fences independently of prose braces', () => {
  const raw = JSON.stringify(assessment);
  assert.deepEqual(parseFitAssessmentOutput('{"note":"not the result"}\n' + raw), { status: 'ok', data: assessment });
  assert.deepEqual(parseFitAssessmentOutput('A literal `{` is not part of the response.\n```json\n' + raw + '\n```'), { status: 'ok', data: assessment });
  assert.deepEqual(parseFitAssessmentOutput('```json ' + raw + '```'), { status: 'ok', data: assessment });
  assert.equal(parseFitAssessmentOutput('{"status":"assessed","categories":[]}\n' + raw).status, 'invalid-format');
  const escapedText = { ...assessment, categories: [{ ...assessment.categories[0], rationale: 'Quoted braces: "{ [] }" and slash \\' }, ...assessment.categories.slice(1)] };
  assert.deepEqual(parsed(escapedText), { status: 'ok', data: escapedText });
});

test('fence recovery does not close at literal backticks inside JSON strings', () => {
  const value = { status: 'insufficient', reason: 'The job text contains ``` and quoted "braces { }".' };
  const json = JSON.stringify(value);
  assert.deepEqual(parseFitAssessmentOutput('```json\n' + json + '\n```'), { status: 'ok', data: value });
  assert.deepEqual(parseFitAssessmentOutput('```json ' + json + '```'), { status: 'ok', data: value });
});
