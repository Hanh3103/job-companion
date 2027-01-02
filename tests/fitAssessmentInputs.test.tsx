import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { FitAssessmentConsentDialog } from '../src/renderer/features/cv/views/FitAssessmentConsentDialog';
import type { FitConsentPreview } from '../src/renderer/features/cv/presenters/useCvDraftPresenter';
const noop = () => {};
const preview: FitConsentPreview = {
  applicationId: '11111111-1111-4111-8111-111111111111', masterId: '22222222-2222-4222-8222-222222222222',
  masterTitle: 'Reviewed master', resumeText: 'Original selected master text', position: 'Developer',
  positionRequirement: 'TypeScript and testing', jobDescription: 'Build reliable services', providerLabel: 'Ollama', model: 'local-model',
};
function markup(includeJob = true, resumeText = 'Edited request-only text', focusInstructions = 'Focus on testing') {
  return renderToStaticMarkup(<FitAssessmentConsentDialog preview={preview}
    options={{ includePosition: includeJob, includeRequirements: includeJob, includeJobDescription: includeJob }}
    resumeText={resumeText} focusInstructions={focusInstructions} error="" isSending={false}
    onChangeText={noop} onChangeFocus={noop} onSetOption={noop} onCancel={noop} onConfirm={noop} />);
}
test('fit inputs are editable, labeled, master-attributed, and free of journal controls', () => {
  const html = markup();
  assert.ok(html.includes('Fit assessment AI inputs'));
  assert.ok(html.includes('Resume text to assess'));
  assert.ok(html.includes('Loaded from selected master: Reviewed master'));
  assert.ok(html.includes('Edited request-only text'));
  assert.equal(html.includes('Original selected master text'), false);
  assert.ok(html.includes('Job description &amp; key requirements'));
  assert.match(html, /type="checkbox"[^>]*checked/);
  assert.equal((html.match(/type="checkbox"/g) ?? []).length, 1);
  assert.ok(html.includes('Evaluation focus or extra instructions (optional)'));
  assert.ok(html.includes('Focus on testing'));
  assert.match(html, /maxlength="60000"/i);
  assert.match(html, /maxlength="2000"/i);
  assert.equal(html.includes('Work Journal'), false);
  assert.equal(html.includes('type="radio"'), false);
  assert.equal(/<button[^>]*disabled[^>]*>Run fit assessment/.test(html), false);
  assert.match(markup(false), /<button[^>]*disabled[^>]*>Run fit assessment/);
  assert.match(markup(true, '  '), /<button[^>]*disabled[^>]*>Run fit assessment/);
});
test('fit cancel and dismissal do not mutate accepted results or saved resume text', () => {
  const hook = readFileSync('src/renderer/features/cv/presenters/useCvDraftPresenter.ts', 'utf8');
  const dialog = readFileSync('src/renderer/features/cv/views/FitAssessmentConsentDialog.tsx', 'utf8');
  const modal = readFileSync('src/renderer/components/ui/Modal.tsx', 'utf8');
  assert.ok(dialog.includes('closeOnBackdrop onCancel={onCancel}'));
  assert.ok(modal.includes('onCancel='));
  const start = hook.indexOf('function closeFitConsent(');
  const end = hook.indexOf('async function openFitConsent', start);
  assert.ok(start >= 0 && end > start);
  const cancel = hook.slice(start, end);
  assert.equal(cancel.includes('setFitAssessment('), false);
  assert.equal(cancel.includes('setFitInputSummary('), false);
  const submitStart = hook.indexOf('async function executeFitAssessment');
  const submitEnd = hook.indexOf('function cancelFitAssessment', submitStart);
  const submit = hook.slice(submitStart, submitEnd);
  assert.ok(submit.includes('isAssessingFitRef.current || isAssessingFit'));
  assert.ok(submit.includes('masterResumeText: request.resumeText'));
  assert.ok(submit.includes('resumeText: fitInputText'));
  assert.ok(submit.includes('focusInstructions: fitFocusInstructions'));
  assert.equal(submit.includes('saveMaster'), false);
  assert.equal(submit.includes('saveContent'), false);
  assert.ok(submit.indexOf('if (!result.ok)') < submit.indexOf('setFitAssessment(result.data)'));
});
