import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  applyAllTailoringSuggestions,
  applyTailoringSuggestion,
} from '../src/renderer/features/cv/models/tailoringSuggestionApply';
import type { TailoringSuggestion } from '../src/shared/contracts/resumeAi';
import { TailorResumePanel } from '../src/renderer/features/cv/views/TailorResumePanel';
import type { TailorResumePresenter } from '../src/renderer/features/cv/presenters/useTailorResumePresenter';

const noop = () => {};
const masterText = 'EXPERIENCE\n• Responsible for building APIs.\nReferences available upon request';
const aiSuggestions: TailoringSuggestion[] = [
  {
    id: 'ai-1',
    action: 'Add',
    detail: 'Highlight TypeScript work already described in the resume.',
    insertText: 'Built typed services.',
  },
  {
    id: 'ai-2',
    action: 'Rewrite',
    detail: 'Use a clearer action verb without adding new facts.',
    find: 'Responsible for building APIs.',
    replace: 'Built APIs with cross-team partners.',
  },
  {
    id: 'ai-3',
    action: 'Remove',
    detail: 'Remove the boilerplate line to keep the resume focused.',
    line: 'References available upon request',
  },
];

function presenter(overrides: Partial<TailorResumePresenter> = {}): TailorResumePresenter {
  return {
    text: masterText,
    suggestions: aiSuggestions,
    appliedIds: [],
    pendingCount: aiSuggestions.length,
    suggestionSourceLabel: 'Ollama — fictional-model',
    statusLabel: 'Master: Saved master',
    statusTone: 'master',
    hasSavedTailored: false,
    isLoading: false,
    isDirty: false,
    isSaving: false,
    saveError: '',
    aiConnected: true,
    isCheckingConnection: false,
    retryAiConnection: async () => {},
    isTailoring: false,
    tailorError: '',
    isConsentOpen: false,
    consentOptions: {
      includePosition: true,
      includeRequirements: true,
      includeJobDescription: true,
    },
    consentPreview: null,
    canTailor: true,
    canSave: true,
    changeText: noop,
    applySuggestion: noop,
    applyAllPending: noop,
    openTailorConsent: async () => {},
    closeTailorConsent: noop,
    setConsentOption: noop,
    executeTailor: async () => {},
    cancelTailor: noop,
    reset: noop,
    save: async () => true,
    ...overrides,
  };
}

test('AI tailoring suggestions apply Add, Rewrite, and Remove edits to the pane text', () => {
  const add = aiSuggestions[0];
  const added = applyTailoringSuggestion(add, masterText);
  assert.equal(added, masterText + '\n• Built typed services.');

  const rewrite = aiSuggestions[1];
  const rewritten = applyTailoringSuggestion(rewrite, masterText);
  assert.ok(rewritten.includes('• Built APIs with cross-team partners.'));
  assert.equal(rewritten.includes('Responsible for building APIs.'), false);

  const remove = aiSuggestions[2];
  const removed = applyTailoringSuggestion(remove, masterText);
  assert.equal(removed.includes('References available upon request'), false);

  assert.equal(applyTailoringSuggestion(rewrite, 'No matching phrase'), 'No matching phrase');

  const all = applyAllTailoringSuggestions(aiSuggestions, masterText);
  assert.ok(all.includes('Built typed services.'));
  assert.ok(all.includes('Built APIs with cross-team partners.'));
  assert.equal(all.includes('References available upon request'), false);
});

test('local non-AI tailoring and fit implementations are removed', () => {
  assert.equal(existsSync('src/renderer/features/cv/models/tailoringSuggestions.ts'), false);
  assert.equal(existsSync('src/renderer/features/cv/models/cvFitAssessment.ts'), false);

  const presenterSource = readFileSync('src/renderer/features/cv/presenters/useTailorResumePresenter.ts', 'utf8');
  assert.equal(presenterSource.includes('buildTailoringSuggestions'), false);
  assert.ok(presenterSource.includes('resumeAi.tailorResume'));
  assert.ok(presenterSource.includes('resumeAi.cancel'));
  assert.ok(presenterSource.includes('consentConfirmed: true'));

  const draftPresenter = readFileSync('src/renderer/features/cv/presenters/useCvDraftPresenter.ts', 'utf8');
  assert.equal(draftPresenter.includes('assessCvFit'), false);
  assert.ok(draftPresenter.includes('resumeAi.assessFit'));
  assert.ok(draftPresenter.includes('consentConfirmed: true'));

  const stage = readFileSync('src/renderer/features/cv/views/ResumeStageDetails.tsx', 'utf8');
  assert.equal(stage.includes('local keyword'), false);
  assert.ok(stage.includes('FitAssessmentResults'));
});

test('Tailor Resume panel presents AI suggestions, status pill, editor, and footer actions without upload UI', () => {
  const html = renderToStaticMarkup(<TailorResumePanel presenter={presenter()} isDisabled={false} />);
  assert.ok(html.includes('AI Tailoring Suggestions'));
  assert.ok(html.includes('AI is disconnected') === false);
  assert.ok(html.includes('3 edits to make'));
  assert.ok(html.includes('AI suggestions from Ollama — fictional-model'));
  assert.ok(html.includes('Apply targeted improvements directly into your tailoring pane on the right.'));
  assert.ok(html.includes('resume-suggestion-card'));
  assert.ok(html.includes('resume-action-add'));
  assert.ok(html.includes('resume-action-rewrite'));
  assert.ok(html.includes('resume-action-remove'));
  assert.ok(html.includes('Apply'));
  assert.equal(html.includes('Apply all'), false);
  assert.ok(html.indexOf('Generate AI suggestions') < html.indexOf('Tailoring Pane'));
  assert.ok(html.includes('Tailoring Pane'));
  assert.ok(html.includes('Master: Saved master'));
  assert.ok(html.includes('resume-tailor-status is-master'));
  assert.ok(html.includes('Tailored resume text'));
  assert.ok(html.includes('resume-tailor-textarea'));
  assert.ok(html.includes('Generate AI suggestion'));
  assert.ok(html.includes('Reset'));
  assert.ok(html.includes('Save tailored draft'));
  assert.equal(html.includes('Upload'), false);
  assert.equal(html.includes('resumeFiles'), false);

  const applied = renderToStaticMarkup(
    <TailorResumePanel
      presenter={presenter({ appliedIds: ['ai-1'], pendingCount: 2 })}
      isDisabled={false}
    />,
  );
  assert.ok(applied.includes('2 edits to make'));
  assert.ok(applied.includes('is-applied'));
  assert.ok(applied.includes('>Applied</button>'));


  const edited = renderToStaticMarkup(
    <TailorResumePanel presenter={presenter({ statusLabel: 'Edited draft', statusTone: 'edited' })} isDisabled={false} />,
  );
  assert.ok(edited.includes('Edited draft'));
  assert.ok(edited.includes('is-edited'));

  const saved = renderToStaticMarkup(
    <TailorResumePanel presenter={presenter({ statusLabel: 'Saved tailored', statusTone: 'saved' })} isDisabled={false} />,
  );
  assert.ok(saved.includes('Saved tailored'));
  assert.ok(saved.includes('is-saved'));

  const errored = renderToStaticMarkup(
    <TailorResumePanel
      presenter={presenter({ tailorError: 'Resume tailoring failed. Your resume text was not modified.' })}
      isDisabled={false}
    />,
  );
  assert.ok(errored.includes('role="alert"'));
  assert.ok(errored.includes('Your resume text was not modified.'));

  const saveErrored = renderToStaticMarkup(
    <TailorResumePanel
      presenter={presenter({ saveError: 'Save failed. Your tailored text remains in the editor.' })}
      isDisabled={false}
    />,
  );
  assert.ok(saveErrored.includes('role="alert"'));
  assert.ok(saveErrored.includes('Your tailored text remains in the editor.'));
});

test('Tailor Resume panel shows AI disconnected, running, and consent states', () => {
  const disconnected = renderToStaticMarkup(
    <TailorResumePanel
      presenter={presenter({ aiConnected: false, suggestions: [], pendingCount: 0, canTailor: false })}
      isDisabled={false}
    />,
  );
  assert.ok(disconnected.includes('role="note"'));
  assert.ok(disconnected.includes('AI model is disconnected'));
  assert.ok(disconnected.includes('Disconnected'));
  assert.ok(disconnected.includes('Open AI Settings'));
  assert.ok(disconnected.includes('Retry connection'));
  assert.match(disconnected, /<textarea(?![^>]*disabled)[^>]*>/);
  assert.match(disconnected, /<button[^>]*class="resume-tailor-reset-button"(?![^>]*disabled)[^>]*>[\s\S]*?Reset</button>/);
  assert.match(disconnected, /<button[^>]*class="resume-tailor-save-button"(?![^>]*disabled)[^>]*>[\s\S]*?Save tailored draft</button>/);
  assert.ok(disconnected.includes('You can still edit and save your tailored draft.'));
  assert.equal(disconnected.includes('resume-suggestion-card'), false);
  assert.equal(disconnected.includes('edits to make'), false);
  assert.match(disconnected, /<button[^>]*disabled=""[^>]*>[\s\S]*Generate AI suggestion/);

  const running = renderToStaticMarkup(
    <TailorResumePanel
      presenter={presenter({ isTailoring: true, canTailor: false, suggestions: [] })}
      isDisabled={false}
    />,
  );
  assert.ok(running.includes('role="status"'));
  assert.ok(running.includes('Generating AI suggestions'));
  assert.ok(running.includes('Cancel'));
  assert.match(running, /<button[^>]*disabled=""[^>]*>[\s\S]*Generating suggestions/);

  const consent = renderToStaticMarkup(
    <TailorResumePanel
      presenter={presenter({
        isConsentOpen: true,
        consentPreview: {
          resumeText: masterText,
          position: 'Fictional Engineer',
          positionRequirement: 'TypeScript',
          jobDescription: 'Build tested services.',
          providerLabel: 'Ollama — fictional-model',
          model: 'fictional-model',
        },
      })}
      isDisabled={false}
    />,
  );
  assert.ok(consent.includes('Review AI tailoring request'));
  assert.ok(consent.includes('Resume text to send:'));
  assert.ok(consent.includes('Position requirements'));
  assert.ok(consent.includes('Send &amp; generate suggestions'));
  assert.equal(consent.includes('Generate immediately'), false);
});

test('Tailor Resume styling matches the 5/7 split, semantic badge colors, and footer actions', () => {
  const css = readFileSync('src/renderer/features/cv/views/resumeStage.css', 'utf8');
  assert.match(css, /\.resume-tailor-grid\s*\{[^}]*grid-template-columns:repeat\(12,minmax\(0,1fr\)\)/);
  assert.match(css, /\.resume-tailor-suggestions\s*\{[^}]*grid-column:span 5/);
  assert.match(css, /\.resume-tailor-pane\s*\{[^}]*grid-column:span 7/);
  assert.match(css, /\.resume-suggestion-card\s*\{[^}]*background:var\(--surface-container-low\)/);
  assert.match(css, /\.resume-suggestion-card\s*\{[^}]*border:1px solid var\(--outline-variant\)/);
  assert.match(css, /\.resume-tailor-count-pill\s*\{[^}]*background:var\(--info-container\)[^}]*color:var\(--on-info-container\)/);
  assert.match(css, /\.resume-action-add\s*\{[^}]*background:var\(--info-container\)[^}]*color:var\(--on-info-container\)/);
  assert.match(css, /\.resume-action-rewrite\s*\{[^}]*background:var\(--warning-container\)[^}]*color:var\(--on-warning-container\)/);
  assert.match(css, /\.resume-action-remove\s*\{[^}]*background:var\(--error-container\)[^}]*color:var\(--on-error-container\)/);
  assert.match(css, /\.resume-suggestion-apply\s*\{[^}]*background:var\(--surface-container-lowest\)/);
  assert.match(css, /\.resume-suggestion-apply\s*\{[^}]*border:1px solid var\(--outline-variant\)/);
  assert.match(css, /\.resume-suggestion-apply\.is-applied[^{]*\{[^}]*background:var\(--success-container\)[^}]*color:var\(--on-success-container\)/);
  assert.match(css, /\.resume-tailor-status\.is-master\s*\{[^}]*background:var\(--surface-container\)/);
  assert.match(css, /\.resume-tailor-status\.is-edited\s*\{[^}]*background:var\(--warning-container\)/);
  assert.match(css, /\.resume-tailor-status\.is-saved\s*\{[^}]*background:var\(--success-container\)/);
  assert.match(css, /\.resume-tailor-textarea\s*\{[^}]*background:var\(--surface-container-lowest\)/);
  assert.match(css, /\.resume-tailor-textarea\s*\{[^}]*border:1px solid var\(--outline-variant\)/);
  assert.match(css, /\.resume-tailor-ai-button\s*\{[^}]*background:var\(--secondary\)[^}]*color:var\(--on-secondary\)/);
  assert.match(css, /\.resume-tailor-reset-button\s*\{[^}]*background:var\(--surface-container-lowest\)/);
  assert.match(css, /\.resume-tailor-reset-button\s*\{[^}]*border:1px solid var\(--outline-variant\)/);
  assert.match(css, /\.resume-tailor-save-button\s*\{[^}]*background:var\(--primary\)[^}]*color:var\(--on-primary\)/);
  assert.match(css, /@media\(max-width:800px\)\s*\{\s*\.resume-tailor-grid\s*\{\s*grid-template-columns:minmax\(0,1fr\)/);
});

test('Tailor Resume panel has no upload UI and wires save, reset, AI application, and icons', () => {
  const panel = readFileSync('src/renderer/features/cv/views/TailorResumePanel.tsx', 'utf8');
  assert.equal(panel.includes('resumeFiles'), false);
  assert.equal(panel.includes('Upload tailored'), false);
  assert.equal(panel.includes('choose('), false);
  assert.ok(panel.includes('<Icon name="auto_awesome"'));
  assert.ok(panel.includes('<Icon name="restart_alt"'));
  assert.ok(panel.includes('<Icon name="save"'));
  assert.ok(panel.includes('presenter.applySuggestion(suggestion.id)'));
  assert.ok(panel.includes('presenter.retryAiConnection()'));
  assert.ok(panel.includes('onOpenAiSettings'));
  assert.ok(panel.includes('presenter.reset'));
  assert.ok(panel.includes('void presenter.save()'));
  assert.ok(panel.includes('presenter.openTailorConsent()'));
  assert.ok(panel.includes('TailorResumeConsentDialog'));

  const hook = readFileSync('src/renderer/features/cv/presenters/useTailorResumePresenter.ts', 'utf8');
  assert.ok(hook.includes('savedContent ?? masterContent'));
  assert.ok(hook.includes('savedContent === null'));
  assert.ok(hook.includes('setText(masterContent)'));
  assert.ok(hook.includes('setAppliedIds([])'));
  assert.ok(hook.includes("statusLabel = 'Saved tailored'"));
  assert.ok(hook.includes("statusLabel = 'Edited draft'"));
  assert.ok(hook.includes('saveContent(text)'));
  assert.ok(hook.includes('applyTailoringSuggestion'));

  const draftPresenter = readFileSync('src/renderer/features/cv/presenters/useCvDraftPresenter.ts', 'utf8');
  assert.ok(draftPresenter.includes('async function saveContent(content: string)'));
  assert.ok(draftPresenter.includes('client.saveDraft(application.id, parsed.data)'));

  const stage = readFileSync('src/renderer/features/cv/views/ResumeStageDetails.tsx', 'utf8');
  assert.ok(stage.includes('tailor.hasSavedTailored'));
  assert.ok(stage.includes('Tailored resume draft saved'));
  assert.ok(stage.includes('<TailorResumePanel presenter={tailor}'));
});

test('connection checking is distinct from disconnected and connected zero-count states', () => {
  const checking = renderToStaticMarkup(<TailorResumePanel presenter={presenter({ aiConnected: null, suggestions: [], pendingCount: 0, canTailor: false })} isDisabled={false} />);
  assert.ok(checking.includes('Checking AI connection'));
  assert.equal(checking.includes('AI model is disconnected'), false);
  const empty = renderToStaticMarkup(<TailorResumePanel presenter={presenter({ suggestions: [], pendingCount: 0 })} isDisabled={false} />);
  assert.ok(empty.includes('0 edits to make'));
});

test('offline pills, settings controls, and disabled generation use requested semantic styling', () => {
  const css = readFileSync('src/renderer/features/cv/views/resumeStage.css', 'utf8');
  assert.match(css, /\.resume-tailor-count-pill\.is-disconnected\s*\{[^}]*background:var\(--error-container\)/);
  assert.match(css, /\.resume-tailor-ai-button:disabled\s*\{[^}]*opacity:\.6; cursor:not-allowed/);
  assert.match(css, /\.resume-tailor-disconnected\s*\{[^}]*background:var\(--surface-container-low\)/);
  assert.match(css, /\.resume-ai-disconnected-pill\s*\{[^}]*background:var\(--error-container\)[^}]*color:var\(--on-error-container\)/);
});

test('Resume shares connection state, preserves offline fit results, and gates only new assessment runs', () => {
  const stage = readFileSync('src/renderer/features/cv/views/ResumeStageDetails.tsx', 'utf8');
  const page = readFileSync('src/renderer/features/applications/views/ApplicationsPage.tsx', 'utf8');
  assert.ok(stage.includes('props.onAiConnectionChange?.(application.id, tailor.aiConnected)'));
  assert.ok(stage.includes('disabled={!aiConnected || busy || !hasText'));
  assert.ok(stage.includes('AI disconnected — connect a model in Settings to re-run'));
  assert.ok(stage.includes('aria-describedby={aiDisconnected'));
  assert.equal(stage.includes('{aiConnected ? ('), false);
  assert.ok(stage.includes('<FitAssessmentResults assessment={fit} />'));
  assert.ok(page.includes('resumeAiConnection?.applicationId === presenter.selectedApplication.id'));
  assert.ok(page.includes('onOpenAiSettings={presenter.openSettings}'));
  assert.ok(page.includes('<Icon name="cloud_off"'));
});

test('AI generation uses selected master text and Apply only marks successful bounded edits', () => {
  const hook = readFileSync('src/renderer/features/cv/presenters/useTailorResumePresenter.ts', 'utf8');
  assert.ok(hook.includes('const resumeText = masterContent;'));
  assert.ok(hook.includes('masterContent === consentRequest.resumeText'));
  assert.ok(hook.includes('if (updated === text)'));
  assert.ok(hook.includes('if (updated.length > 60000)'));
  assert.ok(hook.indexOf('if (updated === text)') < hook.indexOf('setAppliedIds((previous) => previous.includes(id)'));
  const reset = hook.slice(hook.indexOf('  function reset(): void'), hook.indexOf('  async function save()'));
  assert.ok(reset.includes('setText(masterContent)'));
  assert.ok(reset.includes('setAppliedIds([])'));
  assert.equal(reset.includes('clearSuggestions()'), false);
  assert.ok(hook.includes("window.addEventListener('focus', refresh)"));
  assert.ok(hook.includes('token === connectionTokenRef.current'));
});

test('repeated AI Add suggestions do not duplicate an existing bullet after regeneration', () => {
  const added = applyTailoringSuggestion(aiSuggestions[0], masterText);
  assert.equal(applyTailoringSuggestion(aiSuggestions[0], added), added);
  assert.equal(applyTailoringSuggestion(aiSuggestions[0], '- Built typed services.'), '- Built typed services.');
});

test('dirty master switches ask before replacing text and external master changes retain unsaved edits', () => {
  const stage = readFileSync('src/renderer/features/cv/views/ResumeStageDetails.tsx', 'utf8');
  const hook = readFileSync('src/renderer/features/cv/presenters/useTailorResumePresenter.ts', 'utf8');
  assert.ok(stage.includes('if (!tailor.hasSavedTailored && tailor.isDirty) setPendingMasterChange({ id })'));
  assert.ok(stage.includes('onSelectMaster={selectMaster}'));
  assert.ok(stage.includes('tailor.reset(); void draft.selectMaster(id)'));
  assert.ok(hook.includes('if (wasFollowingMaster) setText(masterContent)'));
  assert.ok(hook.includes('Your unsaved edits were kept.'));
});
