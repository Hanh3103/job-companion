import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import type { AiSnapshot } from '../../../../shared/contracts/aiSettings';
import type { InterviewRound } from '../../../../shared/contracts/interviewPrep';
import {
  categoryToRound,
  tailoringFrameworks,
  type AnswerVariant,
  type AnswerVariantOrigin,
  type QuestionCategory,
  type QuestionDeleteImpact,
  type QuestionSummary,
  type TailorAnswerResponse,
  type TailorAnswerRequest,
  type TailoringFramework,
} from '../../../../shared/contracts/questionBank';
import type { QuestionBankApi } from '../../../../preload/questionBankBridge';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { isAiConnectionReady } from '../../settings/models/aiConnection';
import { aiSettingsClient } from '../../settings/aiSettingsClient';
import {
  countQuestionsBySource,
  filterQuestionBank,
  questionKey,
  type QuestionCategoryFilter,
  type QuestionSourceFilter,
} from '../models/questionBankModel';
import { questionBankClient } from '../questionBankClient';

export interface QuestionFormState {
  mode: 'create' | 'edit';
  id?: string;
  category: QuestionCategory;
  prompt: string;
  masterAnswer: string;
}

export interface DeleteQuestionState {
  question: QuestionSummary;
  impact: QuestionDeleteImpact | null;
  isLoadingImpact: boolean;
  error: string;
}

export interface ConsentOptions {
  includePosition: boolean;
  includeRequirements: boolean;
  includeJobDescription: boolean;
}

export function useQuestionBankPresenter(
  applications: readonly Application[],
  onGuardChange?: (guard: ActivityGuard) => void,
  client: QuestionBankApi = questionBankClient,
) {
  const [questions, setQuestions] = useState<QuestionSummary[]>([]);
  const [sourceFilter, setSourceFilter] = useState<QuestionSourceFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<QuestionCategoryFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  // Master answer editor
  const [masterText, setMasterText] = useState('');
  const [isSavingMaster, setIsSavingMaster] = useState(false);
  const [isClearMasterOpen, setIsClearMasterOpen] = useState(false);

  // Personal question add/edit/delete
  const [questionForm, setQuestionForm] = useState<QuestionFormState | null>(null);
  const [isSavingQuestion, setIsSavingQuestion] = useState(false);
  const [questionFormError, setQuestionFormError] = useState('');
  const [deleteState, setDeleteState] = useState<DeleteQuestionState | null>(null);
  const [isDeletingQuestion, setIsDeletingQuestion] = useState(false);

  // Tailoring & role-specific variants
  const [variants, setVariants] = useState<AnswerVariant[]>([]);
  const [isLoadingVariants, setIsLoadingVariants] = useState(false);
  const [variantsError, setVariantsError] = useState('');
  const [targetApplicationId, setTargetApplicationId] = useState('');
  const [targetRound, setTargetRound] = useState<InterviewRound>('Behavioral');
  const [framework, setFramework] = useState<TailoringFramework>('Auto');
  const [tailoredOutput, setTailoredOutput] = useState('');
  const [tailoredOrigin, setTailoredOrigin] = useState<AnswerVariantOrigin>('manual');
  const [tailorResult, setTailorResult] = useState<TailorAnswerResponse | null>(null);
  const [isTailoring, setIsTailoring] = useState(false);
  const [tailorError, setTailorError] = useState('');
  const [isSavingVariant, setIsSavingVariant] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<AnswerVariant | null>(null);
  const [pendingOperationId, setPendingOperationId] = useState<string | null>(null);

  // AI settings & consent preview
  const [aiSnapshot, setAiSnapshot] = useState<AiSnapshot | null>(null);
  const [isAiConnectionChecked, setIsAiConnectionChecked] = useState(false);
  const [isConsentOpen, setIsConsentOpen] = useState(false);
  const [consentRequest, setConsentRequest] = useState<Omit<TailorAnswerRequest, 'includePosition' | 'includeRequirements' | 'includeJobDescription' | 'consentConfirmed'> | null>(null);
  const [consentOptions, setConsentOptions] = useState<ConsentOptions>({
    includePosition: true,
    includeRequirements: true,
    includeJobDescription: true,
  });

  // Dirty navigation guard for switching selection/filters
  const [pendingNavigation, setPendingNavigation] = useState<{ label: string; run: () => void } | null>(null);

  const tailorContextToken = useRef(0);
  const isMounted = useRef(true);
  useEffect(() => () => { isMounted.current = false; }, []);

  const counts = useMemo(() => countQuestionsBySource(questions), [questions]);
  const filteredQuestions = useMemo(
    () => filterQuestionBank(questions, sourceFilter, categoryFilter, searchQuery),
    [questions, sourceFilter, categoryFilter, searchQuery],
  );

  const selectedQuestion = useMemo(
    () => questions.find((item) => questionKey(item.source, item.id) === selectedKey) ?? null,
    [questions, selectedKey],
  );

  const savedMasterText = selectedQuestion?.masterAnswer?.content ?? '';
  const isMasterDirty = Boolean(selectedQuestion) && masterText !== savedMasterText;
  const isTailoredDirty = tailoredOutput.trim().length > 0 && tailorResult !== null;
  const isBusy = isSavingMaster || isSavingQuestion || isDeletingQuestion || isTailoring || isSavingVariant;
  const isDirty = isMasterDirty || isTailoredDirty;

  useEffect(() => {
    onGuardChange?.({ isBusy, isDirty });
  }, [isBusy, isDirty, onGuardChange]);

  useEffect(() => () => {
    onGuardChange?.({ isBusy: false, isDirty: false });
  }, [onGuardChange]);

  useEffect(() => {
    if (!targetApplicationId && applications.length > 0) {
      setTargetApplicationId(applications[0].id);
    } else if (targetApplicationId && !applications.some((app) => app.id === targetApplicationId)) {
      setTargetApplicationId(applications[0]?.id ?? '');
    }
  }, [applications, targetApplicationId]);

  const loadVariants = useCallback(async (question: QuestionSummary | null): Promise<void> => {
    if (!question) {
      setVariants([]);
      setVariantsError('');
      return;
    }
    setIsLoadingVariants(true);
    setVariantsError('');
    try {
      const result = await client.listVariants(question.source, question.id);
      if (!isMounted.current) return;
      if (!result.ok) {
        setVariantsError(result.message);
        return;
      }
      setVariants(result.data);
    } catch {
      if (isMounted.current) setVariantsError('Could not load saved role-specific answers.');
    } finally {
      if (isMounted.current) setIsLoadingVariants(false);
    }
  }, [client]);

  const loadQuestions = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError('');
    try {
      const [questionsResult, aiResult] = await Promise.all([
        client.listQuestions(),
        aiSettingsClient.read().catch(() => null),
      ]);
      if (!isMounted.current) return;
      setAiSnapshot(aiResult?.ok ? aiResult.data : null);
      setIsAiConnectionChecked(true);
      if (!questionsResult.ok) {
        setLoadError(questionsResult.message);
        return;
      }
      setQuestions(questionsResult.data);
      const first = questionsResult.data[0] ?? null;
      setSelectedKey((previous) => {
        if (previous && questionsResult.data.some((q) => questionKey(q.source, q.id) === previous)) {
          return previous;
        }
        return first ? questionKey(first.source, first.id) : null;
      });
    } catch {
      if (isMounted.current) setLoadError('Cannot load Question Bank. Retry to reconnect to local storage.');
    } finally {
      if (isMounted.current) setIsLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const selectedMasterContent = selectedQuestion?.masterAnswer?.content ?? '';
  const selectedCategory = selectedQuestion?.category ?? null;
  const selectedId = selectedQuestion?.id ?? null;
  const selectedSource = selectedQuestion?.source ?? null;

  useEffect(() => {
    setMasterText(selectedMasterContent);
    if (selectedCategory) {
      setTargetRound(categoryToRound(selectedCategory));
    }
    tailorContextToken.current += 1;
    setTailorResult(null);
    setTailorError('');
    setIsConsentOpen(false);
    if (selectedId && selectedSource) {
      void loadVariants({
        source: selectedSource,
        id: selectedId,
      } as QuestionSummary);
    } else {
      void loadVariants(null);
    }
  }, [selectedId, selectedSource, selectedCategory, selectedMasterContent, loadVariants]);

  function guardDirty(label: string, run: () => void): void {
    if (isBusy) return;
    if (isMasterDirty) {
      setPendingNavigation({ label, run });
      return;
    }
    run();
  }

  function selectQuestion(question: QuestionSummary): void {
    const key = questionKey(question.source, question.id);
    if (key === selectedKey) return;
    guardDirty('Switch question and discard unsaved master answer edits?', () => {
      setSelectedKey(key);
      setNotice('');
      setActionError('');
    });
  }

  function applyFilterChange(
    nextSource: QuestionSourceFilter,
    nextCategory: QuestionCategoryFilter,
    nextSearch: string,
  ): void {
    const nextFiltered = filterQuestionBank(questions, nextSource, nextCategory, nextSearch);
    const selectionHidden = Boolean(
      selectedKey && !nextFiltered.some((item) => questionKey(item.source, item.id) === selectedKey),
    );
    const apply = () => {
      setSourceFilter(nextSource);
      setCategoryFilter(nextCategory);
      setSearchQuery(nextSearch);
      if (selectionHidden) {
        const replacement = nextFiltered[0] ?? null;
        setSelectedKey(replacement ? questionKey(replacement.source, replacement.id) : null);
      }
    };
    if (selectionHidden && isMasterDirty) {
      guardDirty('Changing filters will hide the selected question and discard unsaved master edits.', apply);
      return;
    }
    apply();
  }

  async function commitMasterAnswer(clearConfirmed = false): Promise<void> {
    if (!selectedQuestion || isBusy) return;
    const clearingSaved = Boolean(selectedQuestion.masterAnswer?.content.trim()) && masterText.trim().length === 0;
    if (clearingSaved && !clearConfirmed) {
      setIsClearMasterOpen(true);
      return;
    }
    setIsSavingMaster(true);
    setActionError('');
    setNotice('');
    try {
      const result = await client.saveMasterAnswer({
        source: selectedQuestion.source,
        questionId: selectedQuestion.id,
        content: clearingSaved ? '' : masterText,
        expectedRevision: selectedQuestion.masterAnswer?.revision ?? null,
      });
      if (!result.ok) {
        setActionError(result.message);
        return;
      }
      setIsClearMasterOpen(false);
      setQuestions((previous) => previous.map((item) => (
        item.source === selectedQuestion.source && item.id === selectedQuestion.id
          ? { ...item, masterAnswer: result.data }
          : item
      )));
      setMasterText(result.data?.content ?? '');
      setNotice(result.data ? 'Master answer saved.' : 'Master answer cleared.');
    } catch {
      setActionError('Failed to save master answer. Your edits remain in the editor.');
    } finally {
      setIsSavingMaster(false);
    }
  }

  async function submitQuestionForm(): Promise<void> {
    if (!questionForm || isBusy) return;
    setIsSavingQuestion(true);
    setQuestionFormError('');
    try {
      if (questionForm.mode === 'create') {
        const result = await client.createQuestion({
          category: questionForm.category,
          prompt: questionForm.prompt,
          masterAnswer: questionForm.masterAnswer.trim() ? questionForm.masterAnswer : undefined,
        });
        if (!result.ok) {
          setQuestionFormError(result.message);
          return;
        }
        setQuestions((previous) => [result.data, ...previous]);
        setSelectedKey(questionKey(result.data.source, result.data.id));
        setQuestionForm(null);
        setNotice('Personal question added.');
      } else if (questionForm.id) {
        const result = await client.updateQuestion({
          id: questionForm.id,
          category: questionForm.category,
          prompt: questionForm.prompt,
        });
        if (!result.ok) {
          setQuestionFormError(result.message);
          return;
        }
        setQuestions((previous) => previous.map((item) => (
          item.source === 'personal' && item.id === result.data.id ? result.data : item
        )));
        setQuestionForm(null);
        setNotice('Personal question updated.');
      }
    } catch {
      setQuestionFormError('Could not save question. Your input was retained.');
    } finally {
      setIsSavingQuestion(false);
    }
  }

  async function requestDeleteQuestion(question: QuestionSummary): Promise<void> {
    if (question.source !== 'personal' || isBusy) return;
    setDeleteState({ question, impact: null, isLoadingImpact: true, error: '' });
    try {
      const result = await client.getDeleteImpact(question.id);
      setDeleteState((previous) => previous?.question.id === question.id
        ? {
            ...previous,
            isLoadingImpact: false,
            impact: result.ok ? result.data : null,
            error: result.ok ? '' : result.message,
          }
        : previous);
    } catch {
      setDeleteState((previous) => previous?.question.id === question.id
        ? { ...previous, isLoadingImpact: false, error: 'Could not inspect dependent records.' }
        : previous);
    }
  }

  async function confirmDeleteQuestion(): Promise<void> {
    if (!deleteState || isBusy) return;
    const targetId = deleteState.question.id;
    setIsDeletingQuestion(true);
    try {
      const result = await client.removeQuestion(targetId);
      if (!result.ok) {
        setDeleteState((previous) => previous ? { ...previous, error: result.message } : null);
        return;
      }
      const remaining = questions.filter((item) => !(item.source === 'personal' && item.id === targetId));
      setQuestions(remaining);
      if (selectedKey === questionKey('personal', targetId)) {
        const next = remaining[0] ?? null;
        setSelectedKey(next ? questionKey(next.source, next.id) : null);
      }
      setDeleteState(null);
      setNotice('Personal question and its dependent answers deleted.');
    } catch {
      setDeleteState((previous) => previous ? { ...previous, error: 'Deletion failed. Nothing was removed.' } : null);
    } finally {
      setIsDeletingQuestion(false);
    }
  }

  function invalidateTailorContext(): void {
    tailorContextToken.current += 1;
    setTailorResult(null);
    setTailorError('');
    setIsConsentOpen(false);
  }

  async function openTailorConsent(): Promise<void> {
    setTailorError('');
    if (!selectedQuestion || !selectedQuestion.masterAnswer?.content.trim()) {
      setTailorError('Save a non-empty master answer before tailoring with AI.');
      return;
    }
    if (isMasterDirty) {
      setTailorError('Save or discard your unsaved master answer edits before tailoring.');
      return;
    }
    if (!targetApplicationId) {
      setTailorError('Select a target application first.');
      return;
    }
    const target = applications.find(app => app.id === targetApplicationId);
    if (!target) { setTailorError('The target application is no longer available.'); return; }
    const token = ++tailorContextToken.current;
    try {
      const settings = await aiSettingsClient.read();
      if (!isMounted.current || token !== tailorContextToken.current) return;
      if (!settings.ok) {
        setAiSnapshot(null);
        setIsAiConnectionChecked(true);
        setTailorError(settings.message);
        return;
      }
      setAiSnapshot(settings.data);
      setIsAiConnectionChecked(true);
      const configuration = settings.data.configurations.find(item => item.id === settings.data.activeId);
      if (!configuration?.model || !isAiConnectionReady(settings.data)) {
        setTailorError('Choose a ready, active AI provider and model in Settings.');
        return;
      }
      setConsentRequest({ applicationId: target.id, round: targetRound, source: selectedQuestion.source, questionId: selectedQuestion.id, answerText: selectedQuestion.masterAnswer.content, framework, previewContext: { configuration, settingsRevision: settings.data.revision, questionPrompt: selectedQuestion.prompt, position: target.position, positionRequirement: target.positionRequirement, jobDescription: target.jobDescription } });
      setIsConsentOpen(true);
    } catch {
      if (isMounted.current && token === tailorContextToken.current) {
        setAiSnapshot(null);
        setIsAiConnectionChecked(true);
        setTailorError('Could not read the active AI configuration. Nothing was sent.');
      }
    }
  }

  async function executeTailor(): Promise<void> {
    if (!selectedQuestion?.masterAnswer?.content.trim() || !targetApplicationId || isTailoring || !consentRequest) return;
    const target = applications.find(app => app.id === targetApplicationId);
    if (consentRequest.applicationId !== targetApplicationId || consentRequest.round !== targetRound || consentRequest.source !== selectedQuestion.source || consentRequest.questionId !== selectedQuestion.id || consentRequest.answerText !== selectedQuestion.masterAnswer.content || consentRequest.framework !== framework || consentRequest.previewContext.position !== target?.position || consentRequest.previewContext.positionRequirement !== target?.positionRequirement || consentRequest.previewContext.jobDescription !== target?.jobDescription) { setIsConsentOpen(false); setTailorError('The request changed. Open a new AI preview.'); return; }
    const token = ++tailorContextToken.current;
    setIsConsentOpen(false);
    setIsTailoring(true);
    setTailorError('');
    try {
      const result = await client.tailorAnswer({
        ...consentRequest,
        includePosition: consentOptions.includePosition,
        includeRequirements: consentOptions.includeRequirements,
        includeJobDescription: consentOptions.includeJobDescription,
        consentConfirmed: true,
      });
      if (!isMounted.current || token !== tailorContextToken.current) return;
      if (!result.ok) {
        setTailorError(result.message);
        return;
      }
      setTailorResult(result.data);
      setTailoredOutput(result.data.tailoredAnswer);
      setTailoredOrigin('ai');
    } catch {
      if (isMounted.current && token === tailorContextToken.current) {
        setTailorError('AI tailoring failed. Your master answer and prior text were kept.');
      }
    } finally {
      if (isMounted.current) setIsTailoring(false);
    }
  }

  async function saveVariant(confirmedReplace = false): Promise<void> {
    if (!selectedQuestion || !targetApplicationId || isBusy) return;
    if (!tailoredOutput.trim()) {
      setTailorError('Enter or generate answer text before saving to application prep.');
      return;
    }
    const existing = variants.find(
      (item) => item.applicationId === targetApplicationId
        && item.round === targetRound
        && item.source === selectedQuestion.source
        && item.questionId === selectedQuestion.id,
    ) ?? null;

    if (existing && !confirmedReplace) {
      setReplaceTarget(existing);
      return;
    }

    const operationId = pendingOperationId ?? globalThis.crypto.randomUUID();
    setPendingOperationId(operationId);
    setIsSavingVariant(true);
    setTailorError('');
    setNotice('');
    try {
      const result = await client.saveVariant({
        applicationId: targetApplicationId,
        round: targetRound,
        source: selectedQuestion.source,
        questionId: selectedQuestion.id,
        framework: tailorResult?.framework ?? framework,
        resolvedFramework: tailorResult?.framework ?? framework,
        origin: tailoredOrigin,
        content: tailoredOutput,
        expectedRevision: existing?.revision ?? null,
        operationId,
      });
      if (!result.ok) {
        setTailorError(result.message);
        return;
      }
      setReplaceTarget(null);
      setPendingOperationId(null);
      setNotice('Saved to application prep.');
      await loadVariants(selectedQuestion);
      setQuestions((previous) => previous.map((item) => (
        item.source === selectedQuestion.source && item.id === selectedQuestion.id
          ? { ...item, variantCount: existing ? item.variantCount : item.variantCount + 1 }
          : item
      )));
    } catch {
      setTailorError('Could not save variant. Your editor text was retained.');
    } finally {
      setIsSavingVariant(false);
    }
  }

  function loadVariantInEditor(variant: AnswerVariant): void {
    const load = () => {
      invalidateTailorContext();
      setTargetApplicationId(variant.applicationId);
      setTargetRound(variant.round);
      const supported = (tailoringFrameworks as readonly string[]).includes(variant.framework);
      setFramework(supported ? (variant.framework as TailoringFramework) : 'Auto');
      setTailoredOutput(variant.content);
      setTailoredOrigin(variant.origin);
      setNotice(
        supported
          ? 'Loaded saved variant into editor (not saved).'
          : `Loaded historical variant (framework "${variant.framework}" is historical; choose a supported framework before regenerating).`,
      );
    };
    if (isMasterDirty) {
      guardDirty('Loading this variant will discard unsaved master answer edits.', load);
      return;
    }
    load();
  }

  async function copyText(text: string): Promise<void> {
    if (!text.trim()) return;
    setActionError('');
    setNotice('');
    try {
      await globalThis.navigator.clipboard.writeText(text);
      setNotice('Copied to clipboard (standard OS clipboard; visible to other local apps).');
    } catch {
      setActionError('Clipboard copy failed. Select and copy the text manually.');
    }
  }

  const targetApplication = applications.find((app) => app.id === targetApplicationId) ?? null;
  const activeAiConfig = aiSnapshot?.configurations.find((cfg) => cfg.id === aiSnapshot.activeId) ?? null;
  const aiConnected = isAiConnectionChecked ? isAiConnectionReady(aiSnapshot) : null;

  return {
    questions,
    filteredQuestions,
    counts,
    selectedQuestion,
    sourceFilter,
    categoryFilter,
    searchQuery,
    isLoading,
    loadError,
    notice,
    actionError,
    masterText,
    isMasterDirty,
    isSavingMaster,
    isClearMasterOpen,
    questionForm,
    isSavingQuestion,
    questionFormError,
    deleteState,
    isDeletingQuestion,
    variants,
    isLoadingVariants,
    variantsError,
    targetApplicationId,
    targetApplication,
    targetRound,
    framework,
    tailoredOutput,
    tailoredOrigin,
    tailorResult,
    isTailoring,
    tailorError,
    isSavingVariant,
    replaceTarget,
    aiSnapshot,
    activeAiConfig,
    aiConnected,
    isConsentOpen,
    consentOptions,
    pendingNavigation,
    isBusy,
    loadQuestions,
    selectQuestion,
    setSourceFilter: (next: QuestionSourceFilter) => applyFilterChange(next, categoryFilter, searchQuery),
    setCategoryFilter: (next: QuestionCategoryFilter) => applyFilterChange(sourceFilter, next, searchQuery),
    setSearchQuery: (next: string) => applyFilterChange(sourceFilter, categoryFilter, next),
    setMasterText: (value: string) => { setMasterText(value); setActionError(''); },
    saveMasterAnswer: () => commitMasterAnswer(false),
    confirmClearMaster: () => commitMasterAnswer(true),
    cancelClearMaster: () => setIsClearMasterOpen(false),
    openAddQuestion: () => setQuestionForm({
      mode: 'create',
      category: 'Behavioral',
      prompt: '',
      masterAnswer: '',
    }),
    openEditQuestion: (question: QuestionSummary) => setQuestionForm({
      mode: 'edit',
      id: question.id,
      category: question.category,
      prompt: question.prompt,
      masterAnswer: '',
    }),
    updateQuestionForm: (patch: Partial<QuestionFormState>) => {
      setQuestionForm((previous) => previous ? { ...previous, ...patch } : null);
      setQuestionFormError('');
    },
    closeQuestionForm: () => { if (!isSavingQuestion) setQuestionForm(null); },
    submitQuestionForm,
    requestDeleteQuestion,
    confirmDeleteQuestion,
    cancelDeleteQuestion: () => { if (!isDeletingQuestion) setDeleteState(null); },
    setTargetApplicationId: (id: string) => { setTargetApplicationId(id); invalidateTailorContext(); },
    setTargetRound: (round: InterviewRound) => { setTargetRound(round); invalidateTailorContext(); },
    setFramework: (next: TailoringFramework) => { setFramework(next); invalidateTailorContext(); },
    setTailoredOutput: (value: string) => {
      setTailoredOutput(value);
      setTailoredOrigin('manual');
      setPendingOperationId(null);
      setTailorError('');
    },
    openTailorConsent,
    closeTailorConsent: () => setIsConsentOpen(false),
    setConsentOptions,
    executeTailor,
    cancelTailor: () => { void client.cancelTailor(); },
    saveVariant: () => saveVariant(false),
    confirmReplaceVariant: () => saveVariant(true),
    cancelReplaceVariant: () => setReplaceTarget(null),
    loadVariantInEditor,
    copyText,
    confirmPendingNavigation: () => {
      const action = pendingNavigation;
      setPendingNavigation(null);
      action?.run();
    },
    cancelPendingNavigation: () => setPendingNavigation(null),
    dismissNotice: () => setNotice(''),
  };
}
