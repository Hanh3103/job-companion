import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResumeProgressCard } from '../src/renderer/features/cv/views/ResumeStageDetails';
import { MasterResumeSelector } from '../src/renderer/features/cv/views/MasterResumeSelector';
import { ResumeStatusControl } from '../src/renderer/features/cv/views/ResumeStatusControl';
import type { ResumeStep } from '../src/shared/contracts/resumeProgress';
import type { CvDraftPresenter } from '../src/renderer/features/cv/presenters/useCvDraftPresenter';

const noop = () => {};
const master = { id: '11111111-1111-4111-8111-111111111111', title: 'Saved master', archived: false, hasText: true };
function presenter(overrides: Record<string, unknown> = {}): CvDraftPresenter {
  return { masterOptions: [master], selectedMaster: master, isLoadingMaster: false, isSelectingMaster: false,
    isEditing: false, isMasterUnconfirmed: false, selectionError: '', masterOptionsError: '',
    isSaving: false, isDeleting: false, selectMaster: async () => {}, reloadMasterSelection: async () => {}, ...overrides } as unknown as CvDraftPresenter;
}

test('each resume step owns its visible native status control and content row', () => {
  const steps: [ResumeStep, string, string][] = [
    ['master', '1. Master resume', 'Selected'], ['fit', '2. Fit assessment', 'Assessed'],
    ['tailored', '3. Tailored resume', 'Uploaded'], ['apply', '4. Apply resume', 'Not applied'],
  ];
  const html = renderToStaticMarkup(<div className="resume-progress-grid">{steps.map(([step, title, status]) =>
    <ResumeProgressCard key={step} title={title} status={status}
      statusControl={<ResumeStatusControl step={step} value={status} automaticValue={status} automatic disabled={false} onChange={noop} />}>
      <p>Saved summary for {step}</p><button type="button">Action for {step}</button>
    </ResumeProgressCard>)}</div>);
  const cards = [...html.matchAll(/<section class="resume-progress-card"[^>]*>[\s\S]*?<\/section>/g)].map(match => match[0]);
  assert.equal(cards.length, 4);
  steps.forEach(([step, title], index) => {
    const card = cards[index];
    assert.ok(card.includes('aria-label="' + title + '"'));
    const header = card.slice(0, card.indexOf('</header>'));
    assert.ok(header.includes('id="resume-step-status-' + step + '"'));
    assert.ok(header.includes('Auto: '));
    assert.ok(card.includes('resume-progress-card-body'));
    assert.ok(card.includes('Saved summary for ' + step));
    assert.ok(card.includes('Action for ' + step));
    assert.equal(card.includes('<details'), false);
  });
});

test('compact master selection keeps an accessible label and routes upload through Resume Library', () => {
  const html = renderToStaticMarkup(<MasterResumeSelector compact presenter={presenter()} disabled={false} onOpenLibrary={noop} />);
  assert.ok(html.includes('resume-master-selector-compact'));
  assert.ok(html.includes('for="application-master-resume"'));
  assert.ok(html.includes('Saved master resume'));
  assert.ok(html.includes('value="' + master.id + '" selected=""'));
  assert.ok(html.includes('Upload master'));
  assert.ok(html.includes('Open Resume Library to upload or manage master resumes'));
  const regular = renderToStaticMarkup(<MasterResumeSelector presenter={presenter()} disabled={false} onOpenLibrary={noop} />);
  assert.equal(regular.includes('resume-master-selector-compact'), false);
  assert.ok(regular.includes('Manage resume library'));
});

test('compact master selection retains unconfirmed and error guards', () => {
  const unconfirmed = renderToStaticMarkup(<MasterResumeSelector compact presenter={presenter({ isMasterUnconfirmed: true })} disabled={false} onOpenLibrary={noop} />);
  assert.match(unconfirmed, /<select[^>]*disabled/);
  const failed = renderToStaticMarkup(<MasterResumeSelector compact presenter={presenter({ masterOptionsError: 'Saved choices could not load' })} disabled={false} onOpenLibrary={noop} />);
  assert.ok(failed.includes('role="alert"'));
  assert.ok(failed.includes('Reload saved selection'));
  assert.match(failed, /<select[^>]*disabled/);
});

test('integrated resume progress keeps all four controls in cards instead of a collapsed tracking drawer', () => {
  const source = readFileSync(new URL('../src/renderer/features/cv/views/ResumeStageDetails.tsx', import.meta.url), 'utf8');
  const start = source.indexOf('<div className="resume-progress-grid">');
  const end = source.indexOf('{confirmApply &&', start);
  assert.ok(start >= 0 && end > start);
  const progress = source.slice(start, end);
  assert.equal((progress.match(/<ResumeProgressCard /g) ?? []).length, 4);
  assert.equal((progress.match(/statusControl=\{statusControl\(/g) ?? []).length, 4);
  assert.ok(progress.includes('<MasterResumeSelector compact'));
  assert.ok(progress.includes('onOpenLibrary={props.onOpenBaseCv}'));
  assert.ok(progress.includes('onClick={assess}'));
  assert.ok(progress.includes("choose({ slot: 'tailored', applicationId: application.id })"));
  assert.ok(progress.includes('onClick={beginApply}'));
  assert.equal(source.includes('resume-workflow-track'), false);
  assert.equal(source.includes('resume-file-tools'), false);
  assert.ok(source.includes('!draftGuard.isDirty && !tailorGuard.isDirty && !progress.isDirty'));
  assert.ok(source.includes('tailored?.version === applyUploadVersion'));
  assert.ok(source.includes('props.onRecordApplied(appliedDate, applyUploadVersion)'));
  assert.ok(source.includes('It does not send a resume, contact an employer, or move the pipeline stage.'));
  assert.equal(source.includes('Tailored Resume Summary &amp; Highlights'), false);
  assert.equal(source.includes('Optional text draft editor'), false);
  assert.equal(source.includes('CvDraftContent'), false);
  assert.equal(source.includes('AI resume edit generation is not connected'), false);
  assert.ok(source.includes('TailorResumePanel'));
  assert.ok(source.includes('useTailorResumePresenter'));
  assert.ok(source.includes('tailor.hasSavedTailored'));
  assert.ok(source.includes('const aiConnected = tailor.aiConnected === true;'));
  assert.ok(source.includes('if (!aiConnected) return;'));
  assert.ok(source.includes('disabled={!aiConnected || busy || !hasText'));
  assert.ok(source.includes('aria-describedby={aiDisconnected'));
  assert.ok(source.includes('<FitAssessmentResults assessment={fit} />'));
  assert.ok(source.includes('AI disconnected — connect a model in Settings to re-run'));
  assert.equal(source.includes('Local keyword fit assessment'), false);
  assert.ok(source.includes('Review editable assessment inputs loaded from the selected master.'));
  assert.ok(source.includes("fit ? 'Re-run fit assessment' : 'Run fit assessment'"));
  assert.ok(source.includes('draft.fitInputSummary'));
  assert.ok(source.includes('if (progress.markFitAssessed()) lastFit.current = fit'));
  assert.ok(source.includes('FitAssessmentConsentDialog'));
  assert.ok(source.includes('FitAssessmentResults'));
});

test('resume cards use the reference two-column layout with inline actions and a narrow-screen fallback', () => {
  const css = readFileSync(new URL('../src/renderer/features/cv/views/resumeStage.css', import.meta.url), 'utf8');
  assert.ok(css.includes('.resume-progress-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }'));
  assert.ok(css.includes('@media(max-width:767px) { .resume-progress-grid { grid-template-columns:minmax(0,1fr); } }'));
  assert.ok(css.includes('.resume-progress-card-body { display:flex; flex-wrap:wrap;'));
  assert.ok(css.includes('.resume-stage .resume-master-selector-compact { display:flex;'));
  assert.ok(css.includes('min-width:min(200px,100%)'));
  assert.ok(css.includes('.resume-stage .resume-status-select'));
  assert.ok(css.includes('.resume-stage select:focus-visible'));
});

test('fit entry points require tracking readiness before writing assessed status', () => {
  const source = readFileSync(new URL('../src/renderer/features/cv/views/ResumeStageDetails.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('if (progress.isLoading || progress.isSaving || progress.loadError) return;'));
  assert.equal((source.match(/Boolean\(draft.loadError\) \|\| Boolean\(progress.loadError\)/g) ?? []).length, 2);
});
