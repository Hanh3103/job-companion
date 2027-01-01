import type { JSX } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import { interviewRounds, type InterviewRound } from '../../../../shared/contracts/interviewPrep';
import {
  questionCategories,
  tailoringFrameworks,
  type TailoringFramework,
} from '../../../../shared/contracts/questionBank';
import { Icon } from '../../../components/ui/Icon';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { AiDisconnectedBanner } from '../../settings/views/AiDisconnectedBanner';
import { questionKey, type QuestionCategoryFilter } from '../models/questionBankModel';
import { useQuestionBankPresenter } from '../presenters/useQuestionBankPresenter';
import { QuestionBankModals } from './QuestionBankModals';
import './questionBank.css';

interface QuestionBankPageProps {
  applications: readonly Application[];
  isDisabled: boolean;
  onGuardChange: (guard: ActivityGuard) => void;
}

const frameworkLabels: Record<TailoringFramework, string> = {
  Auto: 'Auto — AI recommends best framework',
  STAR: 'STAR — Situation, Task, Action, Result',
  'STAR-L': 'STAR-L — STAR + Key Learning',
  CAR: 'CAR — Context, Action, Result',
  PAR: 'PAR — Problem, Action, Result',
  SOAR: 'SOAR — Situation, Obstacle, Action, Result',
  CARL: 'CARL — Context, Action, Result, Learning',
  PREP: 'PREP — Point, Reason, Example, Point',
  'Metrics & scale': 'Metrics & scale heavy',
  'Cross-team ownership': 'Cross-team ownership',
};

function formatSavedTime(value: string | null): string {
  if (!value) return 'Built-in definition';
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function QuestionBankPage({
  applications,
  isDisabled,
  onGuardChange,
}: Readonly<QuestionBankPageProps>): JSX.Element {
  const presenter = useQuestionBankPresenter(applications, onGuardChange);
  const busy = isDisabled || presenter.isBusy;
  const selected = presenter.selectedQuestion;
  const masterHasContent = Boolean(selected?.masterAnswer?.content.trim());

  return (
    <section className="qb-page" aria-label="Question Bank">
      <header className="qb-page-header">
        <div className="qb-header-title-group">
          <div className="qb-header-title-row">
            <h1>Question Bank</h1>
            <span className="qb-summary-pill">
              {presenter.counts.builtin} built-in · {presenter.counts.personal} personal
            </span>
          </div>
          <p className="qb-header-subtitle">
            Browse built-in and custom interview questions, maintain master answers, and tailor responses with AI.
          </p>
        </div>
        <button type="button" disabled={busy} onClick={presenter.openAddQuestion}>
          + Add question
        </button>
      </header>

      {presenter.aiConnected !== true && <AiDisconnectedBanner />}

      {presenter.notice && (
        <div className="notice" role="status">
          <span>{presenter.notice}</span>
          <button type="button" className="secondary" onClick={presenter.dismissNotice}>
            Dismiss
          </button>
        </div>
      )}

      {presenter.actionError && <p className="alert" role="alert">{presenter.actionError}</p>}
      {presenter.isLoading && <p role="status">Loading Question Bank…</p>}

      {presenter.loadError && (
        <div className="alert" role="alert">
          <p>{presenter.loadError}</p>
          <button type="button" disabled={presenter.isLoading} onClick={() => { void presenter.loadQuestions(); }}>
            Retry loading
          </button>
        </div>
      )}

      {!presenter.isLoading && !presenter.loadError && (
        <div className="qb-layout">
          <section className="qb-list-pane" aria-label="Questions list">
            <div className="qb-filters">
              <div className="qb-source-tabs" role="group" aria-label="Question source filter">
                <button
                  type="button"
                  className={presenter.sourceFilter === 'all' ? 'qb-tab active' : 'qb-tab'}
                  aria-pressed={presenter.sourceFilter === 'all'}
                  disabled={busy}
                  onClick={() => presenter.setSourceFilter('all')}
                >
                  All ({presenter.counts.all})
                </button>
                <button
                  type="button"
                  className={presenter.sourceFilter === 'builtin' ? 'qb-tab active' : 'qb-tab'}
                  aria-pressed={presenter.sourceFilter === 'builtin'}
                  disabled={busy}
                  onClick={() => presenter.setSourceFilter('builtin')}
                >
                  Built-in ({presenter.counts.builtin})
                </button>
                <button
                  type="button"
                  className={presenter.sourceFilter === 'personal' ? 'qb-tab active' : 'qb-tab'}
                  aria-pressed={presenter.sourceFilter === 'personal'}
                  disabled={busy}
                  onClick={() => presenter.setSourceFilter('personal')}
                >
                  Personal ({presenter.counts.personal})
                </button>
              </div>

              <div className="qb-filter-inputs">
                <label htmlFor="qb-search">
                  <span className="sr-only">Search questions and master answers</span>
                  <input
                    id="qb-search"
                    type="search"
                    value={presenter.searchQuery}
                    disabled={busy}
                    placeholder="Search questions..."
                    onChange={(event) => presenter.setSearchQuery(event.target.value)}
                  />
                </label>

                <label htmlFor="qb-category-filter">
                  <span className="sr-only">Filter by category</span>
                  <select
                    id="qb-category-filter"
                    value={presenter.categoryFilter}
                    disabled={busy}
                    aria-label="Filter by category"
                    onChange={(event) => presenter.setCategoryFilter(event.target.value as QuestionCategoryFilter)}
                  >
                    <option value="All">All categories</option>
                    {questionCategories.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {presenter.filteredQuestions.length === 0 ? (
              <p className="qb-empty" role="status">
                No questions match your current filter.
              </p>
            ) : (
              <ul className="qb-question-list">
                {presenter.filteredQuestions.map((question) => {
                  const key = questionKey(question.source, question.id);
                  const isSelected = selected ? questionKey(selected.source, selected.id) === key : false;
                  const ready = Boolean(question.masterAnswer?.content.trim());
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        className={isSelected ? 'qb-question-item selected' : 'qb-question-item'}
                        aria-pressed={isSelected}
                        disabled={busy}
                        onClick={() => presenter.selectQuestion(question)}
                      >
                        <div className="qb-item-top">
                          <div className="qb-item-badges">
                            <span className={question.source === 'builtin' ? 'badge' : 'badge status-offer'}>
                              {question.source === 'builtin' ? 'Built-in' : 'Personal'}
                            </span>
                            <span className="badge status-applied">{question.category}</span>
                          </div>
                          <span className={ready ? 'qb-status-ready' : 'qb-status-needs'}>
                            {ready ? 'Master ready' : 'Needs answer'}
                          </span>
                        </div>
                        <strong className="qb-item-prompt">{question.prompt}</strong>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="qb-detail-pane">
            {!selected ? (
              <div className="qb-card">
                <p className="qb-muted">Select a question from the list or add a new personal question.</p>
              </div>
            ) : (
              <>
                <section className="qb-card" aria-labelledby="qb-master-heading">
                  <header className="qb-card-header qb-card-header-bordered">
                    <div className="qb-card-title-block">
                      <div className="qb-item-badges">
                        <span className={selected.source === 'builtin' ? 'badge' : 'badge status-offer'}>
                          {selected.source === 'builtin' ? 'Built-in' : 'Personal'}
                        </span>
                        <span className="badge status-applied">{selected.category}</span>
                        <span className="badge">Round: {selected.round}</span>
                      </div>
                      <h2 id="qb-master-heading">{selected.prompt}</h2>
                    </div>
                    {selected.source === 'personal' && (
                      <div className="qb-inline-actions">
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => presenter.openEditQuestion(selected)}
                        >
                          <Icon name="edit" size={16} /> Edit
                        </button>
                        <button
                          type="button"
                          className="secondary danger"
                          disabled={busy}
                          onClick={() => { void presenter.requestDeleteQuestion(selected); }}
                        >
                          <Icon name="trash" size={16} /> Delete
                        </button>
                      </div>
                    )}
                  </header>

                  <div className="qb-editor-block">
                    <div className="qb-editor-label-row">
                      <label htmlFor="qb-master-editor">Master Answer</label>
                      <span className="qb-muted qb-tabular">
                        {selected.masterAnswer ? `Updated ${formatSavedTime(selected.masterAnswer.updatedAt)}` : 'Not saved yet'}
                      </span>
                    </div>
                    <textarea
                      id="qb-master-editor"
                      rows={6}
                      maxLength={40000}
                      value={presenter.masterText}
                      disabled={busy}
                      placeholder="Write your reusable STAR-format master answer here..."
                      onChange={(event) => presenter.setMasterText(event.target.value)}
                    />
                  </div>

                  <div className="qb-card-footer-row">
                    <span className="qb-muted">
                      Your master answer stays reusable across every application.
                    </span>
                    <div className="qb-card-actions">
                      {presenter.isMasterDirty && (
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => presenter.setMasterText(selected.masterAnswer?.content ?? '')}
                        >
                          Discard edits
                        </button>
                      )}
                      <button
                        type="button"
                        className="secondary qb-save-master-btn"
                        disabled={busy || (!presenter.isMasterDirty && masterHasContent)}
                        onClick={() => { void presenter.saveMasterAnswer(); }}
                      >
                        <Icon name="save" size={16} /> {presenter.isSavingMaster ? 'Saving…' : 'Save master answer'}
                      </button>
                    </div>
                  </div>
                </section>

                <section className="qb-card" aria-labelledby="qb-tailor-heading">
                  <header className="qb-card-header qb-card-header-bordered">
                    <div className="qb-heading-with-icon">
                      <Icon name="sparkles" size={20} className="qb-icon-secondary" />
                      <h3 id="qb-tailor-heading">Tailor Master Answer with AI</h3>
                    </div>
                    <span className="badge status-interviewing">Role-specific draft</span>
                  </header>

                  <div className="qb-tailor-grid">
                    <label htmlFor="qb-target-app">
                      Target application
                      <select
                        id="qb-target-app"
                        value={presenter.targetApplicationId}
                        disabled={busy || applications.length === 0}
                        onChange={(event) => presenter.setTargetApplicationId(event.target.value)}
                      >
                        {applications.length === 0 ? (
                          <option value="">No applications saved</option>
                        ) : applications.map((app) => (
                          <option key={app.id} value={app.id}>
                            {app.position} — {app.company}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label htmlFor="qb-target-round">
                      Interview round
                      <select
                        id="qb-target-round"
                        value={presenter.targetRound}
                        disabled={busy}
                        onChange={(event) => presenter.setTargetRound(event.target.value as InterviewRound)}
                      >
                        {interviewRounds.map((round) => (
                          <option key={round} value={round}>{round}</option>
                        ))}
                      </select>
                    </label>
                    <label htmlFor="qb-framework">
                      Tailoring emphasis
                      <select
                        id="qb-framework"
                        value={presenter.framework}
                        disabled={busy}
                        onChange={(event) => presenter.setFramework(event.target.value as TailoringFramework)}
                      >
                        {tailoringFrameworks.map((item) => (
                          <option key={item} value={item}>{frameworkLabels[item]}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="qb-card-footer-row">
                    <span className="qb-muted">
                      Adapts your master answer to the selected job description and interview round.
                    </span>
                    {presenter.isTailoring ? (
                      <button type="button" className="secondary danger" onClick={presenter.cancelTailor}>
                        Cancel tailoring
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="qb-ai-button"
                        disabled={busy || !masterHasContent || !presenter.targetApplicationId}
                        onClick={presenter.openTailorConsent}
                      >
                        <Icon name="sparkles" size={16} /> Tailor with AI
                      </button>
                    )}
                  </div>

                  {presenter.tailorError && <p className="alert" role="alert">{presenter.tailorError}</p>}

                  {presenter.tailorResult && (
                    <div className="qb-ai-meta" role="status">
                      <div className="qb-item-badges">
                        <span className="badge status-applied">AI draft · Review required</span>
                        <span className="badge">Framework: {presenter.tailorResult.framework}</span>
                        <span className="badge">{presenter.tailorResult.providerLabel} · {presenter.tailorResult.model}</span>
                      </div>
                      <p className="qb-muted">{presenter.tailorResult.rationale}</p>
                      {presenter.tailorResult.warnings.length > 0 && (
                        <ul className="qb-warnings">
                          {presenter.tailorResult.warnings.map((warning) => (
                            <li key={warning}>{warning}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <label htmlFor="qb-tailored-editor">
                    {presenter.tailoredOrigin === 'ai' ? 'AI-Tailored Answer' : 'Role-Specific Answer (Manual)'}
                    <textarea
                      id="qb-tailored-editor"
                      rows={6}
                      maxLength={40000}
                      value={presenter.tailoredOutput}
                      disabled={busy}
                      placeholder="Generated AI draft or manually written role-specific answer..."
                      onChange={(event) => presenter.setTailoredOutput(event.target.value)}
                    />
                  </label>

                  <div className="qb-card-actions">
                    <button
                      type="button"
                      className="secondary"
                      disabled={busy || !presenter.tailoredOutput.trim()}
                      onClick={() => { void presenter.copyText(presenter.tailoredOutput); }}
                    >
                      <Icon name="duplicate" size={16} /> Copy tailored answer
                    </button>
                    <button
                      type="button"
                      disabled={busy || !presenter.tailoredOutput.trim() || !presenter.targetApplicationId}
                      onClick={() => { void presenter.saveVariant(); }}
                    >
                      <Icon name="save" size={16} /> {presenter.isSavingVariant ? 'Saving…' : 'Save to application prep'}
                    </button>
                  </div>
                </section>

                <section className="qb-card" aria-labelledby="qb-variants-heading">
                  <header className="qb-card-header qb-card-header-bordered">
                    <div className="qb-heading-with-icon">
                      <Icon name="checklist" size={20} className="qb-icon-primary" />
                      <h3 id="qb-variants-heading">Saved Role-Specific Answers</h3>
                      <span className="badge status-applied qb-tabular">
                        {presenter.variants.length} saved
                      </span>
                    </div>
                    <span className="qb-muted">From interview preparation</span>
                  </header>

                  {presenter.isLoadingVariants && <p role="status">Loading saved variants…</p>}
                  {presenter.variantsError && <p className="alert" role="alert">{presenter.variantsError}</p>}

                  {!presenter.isLoadingVariants && !presenter.variantsError && presenter.variants.length === 0 && (
                    <div className="qb-dashed-empty">
                      No role-specific answers saved from interview prep for this question yet. Tailor above and click &quot;Save to application prep&quot;.
                    </div>
                  )}

                  {!presenter.isLoadingVariants && presenter.variants.length > 0 && (
                    <ul className="qb-variant-list">
                      {presenter.variants.map((variant) => (
                        <li
                          key={`${variant.applicationId}:${variant.round}:${variant.source}:${variant.questionId}`}
                          className="qb-variant-item"
                        >
                          <div className="qb-variant-header">
                            <div className="qb-variant-role-line">
                              <strong>{variant.applicationPosition}</strong>
                              <span className="qb-muted">· {variant.applicationCompany}</span>
                            </div>
                            <div className="qb-item-badges">
                              <span className="badge status-interviewing">{variant.round}</span>
                              <span className="badge">{variant.resolvedFramework}</span>
                              <span className="badge">{variant.origin === 'ai' ? 'AI' : 'Manual'}</span>
                              <span className="badge">Stage: {variant.applicationStatus}</span>
                              <span className="qb-muted qb-tabular">{formatSavedTime(variant.updatedAt)}</span>
                            </div>
                          </div>
                          <p className="qb-variant-text">{variant.content}</p>
                          <div className="qb-card-actions">
                            <button
                              type="button"
                              className="secondary qb-compact-btn"
                              disabled={busy}
                              onClick={() => presenter.loadVariantInEditor(variant)}
                            >
                              <Icon name="edit" size={16} /> Load in editor
                            </button>
                            <button
                              type="button"
                              className="secondary qb-compact-btn"
                              disabled={busy}
                              onClick={() => { void presenter.copyText(variant.content); }}
                            >
                              <Icon name="duplicate" size={16} /> Copy
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      )}

      <QuestionBankModals
        selected={selected}
        targetApplication={presenter.targetApplication}
        targetRound={presenter.targetRound}
        framework={presenter.framework}
        activeAiConfig={presenter.activeAiConfig}
        questionForm={presenter.questionForm}
        isSavingQuestion={presenter.isSavingQuestion}
        questionFormError={presenter.questionFormError}
        onUpdateQuestionForm={presenter.updateQuestionForm}
        onCloseQuestionForm={presenter.closeQuestionForm}
        onSubmitQuestionForm={presenter.submitQuestionForm}
        deleteState={presenter.deleteState}
        isDeletingQuestion={presenter.isDeletingQuestion}
        onCancelDeleteQuestion={presenter.cancelDeleteQuestion}
        onConfirmDeleteQuestion={presenter.confirmDeleteQuestion}
        isClearMasterOpen={presenter.isClearMasterOpen}
        isSavingMaster={presenter.isSavingMaster}
        onCancelClearMaster={presenter.cancelClearMaster}
        onConfirmClearMaster={presenter.confirmClearMaster}
        replaceTarget={presenter.replaceTarget}
        isSavingVariant={presenter.isSavingVariant}
        onCancelReplaceVariant={presenter.cancelReplaceVariant}
        onConfirmReplaceVariant={presenter.confirmReplaceVariant}
        isConsentOpen={presenter.isConsentOpen}
        consentOptions={presenter.consentOptions}
        onSetConsentOptions={presenter.setConsentOptions}
        onCloseTailorConsent={presenter.closeTailorConsent}
        onExecuteTailor={presenter.executeTailor}
        pendingNavigation={presenter.pendingNavigation}
        onCancelPendingNavigation={presenter.cancelPendingNavigation}
        onConfirmPendingNavigation={presenter.confirmPendingNavigation}
      />
    </section>
  );
}
