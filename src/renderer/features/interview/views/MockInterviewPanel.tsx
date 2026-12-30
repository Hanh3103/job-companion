import type { JSX, RefObject } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import { tailoringFrameworks } from '../../../../shared/contracts/questionBank';
import { Icon } from '../../../components/ui/Icon';
import { Modal } from '../../../components/ui/Modal';
import type { InterviewWorkspacePresenter } from '../presenters/useInterviewWorkspacePresenter';
import type { MockPrepPresenter } from '../presenters/useMockPrepPresenter';

interface Props {
  application: Application; workspace: InterviewWorkspacePresenter; mock: MockPrepPresenter; isDisabled: boolean;
  selectorRef: RefObject<HTMLSelectElement | null>; addQuestionRef: RefObject<HTMLButtonElement | null>;
  onSelectQuestion: (key: string) => void; onNextQuestion: () => void; onUseMaster: () => void; onLoadVariant: () => void;
}
export function MockInterviewPanel({ application, workspace, mock, isDisabled, selectorRef, onSelectQuestion, onNextQuestion, onUseMaster, onLoadVariant }: Props): JSX.Element {
  const busy = isDisabled || workspace.isBusy || mock.busy;
  const disabled = busy || !mock.ready;
  const master = mock.questionSummary?.masterAnswer;
  const hasMaster = Boolean(master?.content.trim());
  return <div className="interview-panel-content">
    {workspace.questionsLoadError && <div className="alert" role="alert"><p>{workspace.questionsLoadError}</p><button type="button" className="secondary" disabled={busy} onClick={() => void workspace.loadQuestions()}>Retry questions</button></div>}
    {mock.loading && <p role="status">Loading Question Bank answers…</p>}
    {mock.error && <div className="alert" role="alert"><p>{mock.error}</p><button type="button" className="secondary" disabled={busy} onClick={mock.retry}>Retry saved answers</button></div>}

    <div className="interview-practice-grid question-bank-prep-grid">
      <section className="mock-question-column" aria-label="Interview Question and Master Answer">
        <header className="interview-workspace-heading"><h3>Interview Question &amp; Master Answer</h3><span className="badge status-interviewing">Step: {workspace.activeRound}</span></header>
        <section className="interview-question-card">
          <header><h3>Interviewer question</h3><button type="button" className="secondary" disabled={busy || workspace.questionsLoading || workspace.questionOptions.length < 2} onClick={onNextQuestion}>Next question →</button></header>
          <label className="mock-question-picker">Question<select ref={selectorRef} value={workspace.selectedQuestionKey ?? ''} disabled={busy || workspace.questionsLoading || !workspace.questionOptions.length} onChange={event => onSelectQuestion(event.target.value)}>{!workspace.questionOptions.length && <option value="">No questions for this round</option>}{workspace.questionOptions.map(question => <option key={question.key} value={question.key}>{question.prompt}</option>)}</select></label>
          <p className="interview-question-prompt">{mock.questionSummary?.prompt ?? workspace.selectedQuestion?.prompt ?? 'Add questions in Question Bank to prepare for this round.'}</p>
        </section>
        <section className="interview-question-card">
          <header><h3>Saved Master Answer</h3><span className="badge">{hasMaster ? 'Saved' : 'Empty'}</span></header>
          {hasMaster ? <><p className="mock-answer-text">{master!.content}</p><button type="button" className="secondary" disabled={disabled} onClick={onUseMaster}>Use master in draft</button></> : <div className="interview-empty">No master answer saved yet</div>}
          <p className="interview-help">Managed in Question Bank. Tailoring never changes your reusable master answer.</p>
        </section>
        {workspace.answerHasSavedRecord && <details className="mock-legacy-answer"><summary>Previous STAR practice notes</summary>{Object.entries(workspace.answerDraft).map(([field, text]) => text && <p key={field}><strong>{field}: </strong>{text}</p>)}</details>}
      </section>
      <section className="interview-answer-card" aria-label="Role-specific answer editor">
        <div className="mock-tailoring-controls"><label>Tailoring framework<select value={mock.framework} disabled={disabled} onChange={event => { const framework = tailoringFrameworks.find(value => value === event.target.value); if (framework) mock.change({ framework }); }}>{tailoringFrameworks.map(value => <option key={value} value={value}>{value === 'Auto' ? 'Auto — AI recommends best framework' : value === 'Metrics & scale' ? 'Metrics & scale heavy' : value}</option>)}</select></label><button type="button" className="secondary mock-ai-action" disabled={disabled || !mock.draftText.trim()} onClick={() => void mock.openConsent()}><Icon name="sparkles" size={16} />Tailor with AI</button></div>
        <label>Your draft / talking points<textarea rows={4} maxLength={40000} disabled={disabled} value={mock.draftText} onChange={event => mock.change({ draftText: event.target.value })} placeholder="Use your master answer or write your talking points…" /></label>
        <label><span className="mock-editor-label">Tailored Answer for this Position<span className="badge">{mock.variant?.content === mock.tailoredText && mock.variant ? 'Saved to prep' : mock.dirty ? 'Unsaved' : mock.savedAt ? 'Saved locally' : 'Not saved'}</span></span><textarea rows={5} maxLength={40000} disabled={disabled} value={mock.tailoredText} onChange={event => mock.change({ tailoredText: event.target.value })} placeholder="Review and edit your role-specific answer…" /></label>
        {mock.variant && <details className="mock-saved-role-answer"><summary>Saved application prep answer · {mock.variant.resolvedFramework}</summary><p className="mock-answer-text">{mock.variant.content}</p><button type="button" className="secondary" disabled={disabled} onClick={onLoadVariant}>Load saved prep answer</button></details>}
        {mock.savedAt && <small className="interview-help">Last saved <time dateTime={mock.savedAt}>{new Date(mock.savedAt).toLocaleString()}</time></small>}
        <div className="interview-form-actions"><button type="button" className="secondary" disabled={disabled} onClick={() => void mock.saveMock()}>Save for this mock interview only</button><button type="button" disabled={disabled || !mock.tailoredText.trim()} onClick={() => void mock.saveVariant()}>Save tailored answer</button></div>
      </section>
    </div>
    {mock.consentOpen && <Modal title="Review AI tailoring request" onCancel={() => mock.setConsentOpen(false)}><p>Provider / model: <strong>{mock.preview?.label}</strong></p><p>Round: {mock.preview?.request.round} · Framework: {mock.preview?.request.framework}</p><p>{mock.preview?.kind === 'cloud' ? 'This sends the selected text to the cloud provider. Provider charges and retention policies may apply.' : 'This sends the selected text to your configured local runtime, which may keep logs.'} Nothing is sent until you confirm.</p><pre className="mock-request-preview">{(mock.preview?.questionPrompt ?? '') + '\n\n' + (mock.preview?.request.answerText ?? '')}</pre><label className="mock-consent-choice"><input type="checkbox" checked={mock.includePosition} onChange={event => mock.setIncludePosition(event.target.checked)} />Include role title</label>{mock.includePosition && <p>{mock.preview?.position ?? application.position}</p>}<label className="mock-consent-choice"><input type="checkbox" checked={mock.includeRequirements} onChange={event => mock.setIncludeRequirements(event.target.checked)} />Include saved requirements</label>{mock.includeRequirements && <pre className="mock-request-preview">{mock.preview?.requirements || 'No requirements saved.'}</pre>}<label className="mock-consent-choice"><input type="checkbox" checked={mock.includeJobDescription} onChange={event => mock.setIncludeJobDescription(event.target.checked)} />Include saved job description</label>{mock.includeJobDescription && <pre className="mock-request-preview">{mock.preview?.jobDescription || 'No job description saved.'}</pre>}<div className="actions"><button type="button" className="secondary" onClick={() => mock.setConsentOpen(false)}>Cancel</button><button type="button" onClick={() => void mock.tailor()}>Send and tailor</button></div></Modal>}
    {mock.replaceOpen && <Modal title="Replace saved role answer?" onCancel={() => mock.setReplaceOpen(false)}><p>This replaces the shared answer for this application, question, and {workspace.activeRound} round, including its framework and origin. Question Bank will show the updated answer. The master stays unchanged.</p><pre className="mock-request-preview">{mock.variant?.content}</pre><div className="actions"><button type="button" className="secondary" onClick={() => mock.setReplaceOpen(false)}>Cancel</button><button type="button" onClick={() => void mock.saveVariant(true)}>Replace saved answer</button></div></Modal>}
  </div>;
}
