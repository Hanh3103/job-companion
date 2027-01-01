import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Interview } from '../../../../shared/contracts/activity';
import type { Application } from '../../../../shared/contracts/application';
import {
  emptyPracticeAnswer,
  emptyPrepNotes,
  interviewProgressInput,
  interviewRounds,
  interviewRound,
  manualInterviewStatus,
  personalQuestionInput,
  practiceAnswerInput,
  practiceQuestionKey,
  prepNotesInput,
  type AutoInterviewStatus,
  type InterviewProgress,
  type InterviewRound as InterviewRoundValue,
  type ManualInterviewStatus,
  type PersonalQuestion,
  type PersonalQuestionInput,
  type PracticeAnswerInput,
  type PrepNotesInput,
} from '../../../../shared/contracts/interviewPrep';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { interviewClient, type InterviewScreenApi } from '../interviewClient';
import {
  buildQuestionOptions,
  deriveAutoInterviewStatus,
  findQuestionOption,
  isSameAnswer,
  isSameNotes,
  resolveNextQuestionTarget,
  sortPersonalQuestions,
  type InterviewQuestionOption,
} from '../models/interviewWorkspace';

export type InterviewWorkspaceTab = 'mock' | 'notes';

export interface RoundStatusSummary {
  round: InterviewRoundValue;
  override: ManualInterviewStatus | null;
  auto: AutoInterviewStatus | null;
}

export interface InterviewQuestionEditorState {
  mode: 'create' | 'edit';
  id: string | null;
  values: PersonalQuestionInput;
  errors: Record<string, string>;
  error: string;
}

export interface InterviewWorkspacePresenter {
  activeRound: InterviewRoundValue;
  activeTab: InterviewWorkspaceTab;
  roundStatuses: RoundStatusSummary[];
  progressLoading: boolean;
  progressLoadError: string;
  savingRound: InterviewRoundValue | null;
  pendingProgressRound: InterviewRoundValue | null;
  progressSaveError: string;

  interviews: Interview[];
  interviewsLoading: boolean;
  interviewsError: string;
  personalQuestions: PersonalQuestion[];
  questionsLoading: boolean;
  questionsLoadError: string;
  questionNotice: string;
  questionEditor: InterviewQuestionEditorState | null;
  questionSaving: boolean;
  deleteQuestionTarget: PersonalQuestion | null;
  deletingQuestion: boolean;
  deleteQuestionError: string;
  questionFocusSignal: number;

  questionOptions: InterviewQuestionOption[];
  selectedQuestionKey: string | undefined;
  selectedQuestion: InterviewQuestionOption | null;

  answerDraft: PracticeAnswerInput;
  answerLoading: boolean;
  answerLoadError: string;
  answerSaving: boolean;
  answerSaveError: string;
  answerHasSavedRecord: boolean;
  answerUpdatedAt: string | null;
  answerNotice: string;
  answerDirty: boolean;

  notesDraft: PrepNotesInput;
  notesLoading: boolean;
  notesLoadError: string;
  notesSaving: boolean;
  notesSaveError: string;
  notesHasSavedRecord: boolean;
  notesUpdatedAt: string | null;
  notesNotice: string;
  notesDirty: boolean;

  isLoading: boolean;
  isSavingAny: boolean;
  isBusy: boolean;
  isDirty: boolean;
  isRoundDiscardOpen: boolean;
  isAnswerDiscardOpen: boolean;

  loadProgress: () => Promise<void>;
  changeProgress: (round: InterviewRoundValue, value: string) => void;
  retryProgress: () => void;
  reloadSavedProgress: () => void;

  loadInterviews: () => Promise<void>;
  loadQuestions: () => Promise<void>;

  selectRound: (round: InterviewRoundValue) => void;
  openWorkspace: (round: InterviewRoundValue, tab: InterviewWorkspaceTab) => void;
  setActiveTab: (tab: InterviewWorkspaceTab) => void;
  keepEditingRound: () => void;
  discardRoundChanges: () => void;

  selectQuestion: (key: string) => void;
  nextQuestion: () => void;
  keepEditingAnswer: () => void;
  discardAnswerChanges: () => void;

  beginAddQuestion: () => void;
  beginEditQuestion: (question: PersonalQuestion) => void;
  changeQuestionPrompt: (prompt: string) => void;
  changeQuestionRound: (value: string) => void;
  cancelQuestionEditor: () => void;
  saveQuestion: () => Promise<void>;
  requestDeleteQuestion: (question: PersonalQuestion) => void;
  cancelDeleteQuestion: () => void;
  confirmDeleteQuestion: () => Promise<void>;
  dismissQuestionNotice: () => void;

  changeAnswerField: (field: keyof PracticeAnswerInput, value: string) => void;
  saveAnswer: () => Promise<void>;
  retryAnswer: () => Promise<void>;
  reloadAnswer: () => void;
  dismissAnswerNotice: () => void;

  changeNotesField: (field: keyof PrepNotesInput, value: string) => void;
  saveNotes: () => Promise<void>;
  retryNotes: () => Promise<void>;
  reloadNotes: () => void;
  dismissNotesNotice: () => void;
}

function initialRound(stage: string): InterviewRoundValue {
  return (interviewRounds as readonly string[]).includes(stage)
    ? stage as InterviewRoundValue
    : 'HR';
}

function answerInputFrom(answer: PracticeAnswerInput): PracticeAnswerInput {
  return {
    situation: answer.situation,
    task: answer.task,
    action: answer.action,
    result: answer.result,
  };
}

function notesInputFrom(notes: PrepNotesInput): PrepNotesInput {
  return {
    questionsToAsk: notes.questionsToAsk,
    talkingPoints: notes.talkingPoints,
  };
}

function fieldErrorsFrom(issues: readonly { path: readonly PropertyKey[]; message: string }[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[String(issue.path[0])] = issue.message;
  return errors;
}

export function useInterviewWorkspacePresenter(
  application: Application,
  onGuardChange: (guard: ActivityGuard) => void,
  refreshToken = 0,
  client: InterviewScreenApi = interviewClient,
): InterviewWorkspacePresenter {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const [activeRound, setActiveRound] = useState<InterviewRoundValue>(() => initialRound(application.interviewStage));
  const [activeTab, setActiveTabState] = useState<InterviewWorkspaceTab>('mock');
  const [now, setNow] = useState(() => Date.now());

  const [progress, setProgress] = useState<InterviewProgress>({});
  const [savedProgress, setSavedProgress] = useState<InterviewProgress>({});
  const [progressLoading, setProgressLoading] = useState(true);
  const [progressLoadError, setProgressLoadError] = useState('');
  const [savingRound, setSavingRound] = useState<InterviewRoundValue | null>(null);
  const [pendingProgressRound, setPendingProgressRound] = useState<InterviewRoundValue | null>(null);
  const [progressSaveError, setProgressSaveError] = useState('');
  const progressRequest = useRef(false);

  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [interviewsLoading, setInterviewsLoading] = useState(true);
  const [interviewsError, setInterviewsError] = useState('');
  const interviewsRequest = useRef(false);

  const [personalQuestions, setPersonalQuestions] = useState<PersonalQuestion[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState(true);
  const [questionsLoadError, setQuestionsLoadError] = useState('');
  const questionsRequest = useRef(false);
  const [questionEditor, setQuestionEditor] = useState<InterviewQuestionEditorState | null>(null);
  const [questionSaving, setQuestionSaving] = useState(false);
  const [deleteQuestionTarget, setDeleteQuestionTarget] = useState<PersonalQuestion | null>(null);
  const [deletingQuestion, setDeletingQuestion] = useState(false);
  const [deleteQuestionError, setDeleteQuestionError] = useState('');
  const [questionNotice, setQuestionNotice] = useState('');
  const [questionFocusSignal, setQuestionFocusSignal] = useState(0);
  const [selectedKeysByRound, setSelectedKeysByRound] = useState<Partial<Record<InterviewRoundValue, string>>>({});

  const [answerDraft, setAnswerDraft] = useState<PracticeAnswerInput>(() => emptyPracticeAnswer());
  const [answerBaseline, setAnswerBaseline] = useState<PracticeAnswerInput>(() => emptyPracticeAnswer());
  const [answerHasSavedRecord, setAnswerHasSavedRecord] = useState(false);
  const [answerUpdatedAt, setAnswerUpdatedAt] = useState<string | null>(null);
  const [answerLoading, setAnswerLoading] = useState(false);
  const [answerLoadError, setAnswerLoadError] = useState('');
  const [answerSaving, setAnswerSaving] = useState(false);
  const [answerSaveError, setAnswerSaveError] = useState('');
  const [answerUnconfirmed, setAnswerUnconfirmed] = useState(false);
  const [answerNotice, setAnswerNotice] = useState('');
  const [answerReloadToken, setAnswerReloadToken] = useState(0);
  const answerRequest = useRef(false);

  const [notesDraft, setNotesDraft] = useState<PrepNotesInput>(() => emptyPrepNotes());
  const [notesBaseline, setNotesBaseline] = useState<PrepNotesInput>(() => emptyPrepNotes());
  const [notesHasSavedRecord, setNotesHasSavedRecord] = useState(false);
  const [notesUpdatedAt, setNotesUpdatedAt] = useState<string | null>(null);
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesLoadError, setNotesLoadError] = useState('');
  const [notesSaving, setNotesSaving] = useState(false);
  const [notesSaveError, setNotesSaveError] = useState('');
  const [notesUnconfirmed, setNotesUnconfirmed] = useState(false);
  const [notesNotice, setNotesNotice] = useState('');
  const [notesReloadToken, setNotesReloadToken] = useState(0);
  const notesRequest = useRef(false);

  const [pendingRoundAction, setPendingRoundAction] = useState<{ run: () => void } | null>(null);
  const [pendingAnswerAction, setPendingAnswerAction] = useState<{ run: () => void } | null>(null);

  const loadProgress = useCallback(async (): Promise<void> => {
    if (progressRequest.current) return;
    progressRequest.current = true;
    setProgressLoading(true);
    setProgressLoadError('');
    setProgressSaveError('');
    try {
      const result = await client.getProgress(application.id);
      if (!mounted.current) return;
      if (!result.ok) {
        setProgressLoadError(result.message);
        return;
      }
      const parsed = interviewProgressInput.parse(result.data);
      setProgress(parsed);
      setSavedProgress(parsed);
      setPendingProgressRound(null);
    } catch {
      if (mounted.current) {
        setProgressLoadError('Cannot load interview statuses. Retry to reconnect to local storage.');
      }
    } finally {
      progressRequest.current = false;
      if (mounted.current) setProgressLoading(false);
    }
  }, [application.id, client]);

  const loadInterviews = useCallback(async (): Promise<void> => {
    if (interviewsRequest.current) return;
    interviewsRequest.current = true;
    setInterviewsLoading(true);
    setInterviewsError('');
    try {
      const result = await client.listInterviews(application.id);
      if (!mounted.current) return;
      if (!result.ok) {
        setInterviewsError(result.message);
        return;
      }
      setInterviews(result.data);
      setNow(Date.now());
    } catch {
      if (mounted.current) {
        setInterviewsError('Cannot load scheduled interviews. Auto statuses are unavailable; retry to reconnect.');
      }
    } finally {
      interviewsRequest.current = false;
      if (mounted.current) setInterviewsLoading(false);
    }
  }, [application.id, client]);

  const loadQuestions = useCallback(async (): Promise<void> => {
    if (questionsRequest.current) return;
    questionsRequest.current = true;
    setQuestionsLoading(true);
    setQuestionsLoadError('');
    try {
      const result = await client.listQuestions();
      if (!mounted.current) return;
      if (!result.ok) {
        setQuestionsLoadError(result.message);
        return;
      }
      setPersonalQuestions(sortPersonalQuestions(result.data));
    } catch {
      if (mounted.current) {
        setQuestionsLoadError('Cannot load personal questions. Built-in questions remain available; retry to reconnect.');
      }
    } finally {
      questionsRequest.current = false;
      if (mounted.current) setQuestionsLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void loadProgress();
    void loadInterviews();
    void loadQuestions();
  }, [loadProgress, loadInterviews, loadQuestions]);

  const lastRefreshToken = useRef(refreshToken);
  useEffect(() => {
    if (lastRefreshToken.current === refreshToken) return;
    lastRefreshToken.current = refreshToken;
    void loadInterviews();
  }, [refreshToken, loadInterviews]);

  useEffect(() => {
    function handleWindowFocus(): void {
      setNow(Date.now());
    }
    window.addEventListener('focus', handleWindowFocus);
    return () => window.removeEventListener('focus', handleWindowFocus);
  }, []);

  const questionOptions = useMemo(
    () => buildQuestionOptions(activeRound, personalQuestions),
    [activeRound, personalQuestions],
  );
  const selectedQuestionKey = useMemo(() => {
    const preferred = selectedKeysByRound[activeRound];
    if (preferred && questionOptions.some((question) => question.key === preferred)) return preferred;
    return questionOptions[0]?.key;
  }, [selectedKeysByRound, activeRound, questionOptions]);
  const selectedQuestion = findQuestionOption(questionOptions, selectedQuestionKey);

  useEffect(() => {
    const question = selectedQuestion;
    if (!question) {
      setAnswerDraft(emptyPracticeAnswer());
      setAnswerBaseline(emptyPracticeAnswer());
      setAnswerHasSavedRecord(false);
      setAnswerUpdatedAt(null);
      setAnswerLoadError('');
      setAnswerSaveError('');
      setAnswerUnconfirmed(false);
      setAnswerNotice('');
      setAnswerLoading(false);
      return;
    }

    let cancelled = false;
    answerRequest.current = true;
    setAnswerDraft(emptyPracticeAnswer());
    setAnswerBaseline(emptyPracticeAnswer());
    setAnswerHasSavedRecord(false);
    setAnswerUpdatedAt(null);
    setAnswerLoadError('');
    setAnswerSaveError('');
    setAnswerUnconfirmed(false);
    setAnswerNotice('');
    setAnswerLoading(true);

    void client.getAnswer(application.id, question.source, question.id)
      .then((result) => {
        if (cancelled || !mounted.current) return;
        if (!result.ok) {
          setAnswerLoadError(result.message);
          return;
        }
        if (!result.data) return;
        const input = answerInputFrom(result.data);
        setAnswerDraft(input);
        setAnswerBaseline(input);
        setAnswerHasSavedRecord(true);
        setAnswerUpdatedAt(result.data.updatedAt);
      })
      .catch(() => {
        if (!cancelled && mounted.current) {
          setAnswerLoadError('Cannot load the saved practice answer. Retry to reconnect to local storage.');
        }
      })
      .finally(() => {
        answerRequest.current = false;
        if (!cancelled && mounted.current) setAnswerLoading(false);
      });

    return () => { cancelled = true; };
  }, [application.id, client, selectedQuestionKey, answerReloadToken]);

  useEffect(() => {
    let cancelled = false;
    notesRequest.current = true;
    setNotesDraft(emptyPrepNotes());
    setNotesBaseline(emptyPrepNotes());
    setNotesHasSavedRecord(false);
    setNotesUpdatedAt(null);
    setNotesLoadError('');
    setNotesSaveError('');
    setNotesUnconfirmed(false);
    setNotesNotice('');
    setNotesLoading(true);

    void client.getNotes(application.id, activeRound)
      .then((result) => {
        if (cancelled || !mounted.current) return;
        if (!result.ok) {
          setNotesLoadError(result.message);
          return;
        }
        if (!result.data) return;
        const input = notesInputFrom(result.data);
        setNotesDraft(input);
        setNotesBaseline(input);
        setNotesHasSavedRecord(true);
        setNotesUpdatedAt(result.data.updatedAt);
      })
      .catch(() => {
        if (!cancelled && mounted.current) {
          setNotesLoadError('Cannot load saved prep notes. Retry to reconnect to local storage.');
        }
      })
      .finally(() => {
        notesRequest.current = false;
        if (!cancelled && mounted.current) setNotesLoading(false);
      });

    return () => { cancelled = true; };
  }, [application.id, activeRound, client, notesReloadToken]);

  const isSavingAny = savingRound !== null || questionSaving || deletingQuestion || answerSaving || notesSaving;
  const isLoading = progressLoading || interviewsLoading || questionsLoading || notesLoading || answerLoading;
  const progressDirty = pendingProgressRound !== null;
  const answerDirty = answerUnconfirmed || !isSameAnswer(answerDraft, answerBaseline);
  const notesDirty = notesUnconfirmed || !isSameNotes(notesDraft, notesBaseline);
  const isDirty = progressDirty || answerDirty || notesDirty;
  const isBusy = isSavingAny || isLoading;

  useLayoutEffect(() => {
    onGuardChange({ isBusy, isDirty });
  }, [isBusy, isDirty, onGuardChange]);

  const roundStatuses = useMemo<RoundStatusSummary[]>(() => {
    return interviewRounds.map((round) => ({
      round,
      override: progress[round] ?? null,
      auto: !interviewsLoading && !interviewsError
        ? deriveAutoInterviewStatus(round, interviews, now)
        : null,
    }));
  }, [progress, interviews, interviewsLoading, interviewsError, now]);

  async function persistProgress(round: InterviewRoundValue, status: ManualInterviewStatus | null): Promise<void> {
    if (progressRequest.current) return;
    progressRequest.current = true;
    setSavingRound(round);
    setProgressSaveError('');
    try {
      const result = await client.saveProgress(application.id, round, status);
      if (!mounted.current) return;
      if (!result.ok) {
        setProgressSaveError(result.message);
        return;
      }
      const parsed = interviewProgressInput.parse(result.data);
      setProgress(parsed);
      setSavedProgress(parsed);
      setPendingProgressRound(null);
    } catch {
      if (mounted.current) {
        setProgressSaveError('Could not confirm the status save. Your selection is retained; retry or reload saved statuses.');
      }
    } finally {
      progressRequest.current = false;
      if (mounted.current) setSavingRound(null);
    }
  }

  function changeProgress(round: InterviewRoundValue, value: string): void {
    if (
      progressRequest.current
      || progressLoading
      || progressLoadError
      || isSavingAny
      || (pendingProgressRound !== null && pendingProgressRound !== round)
    ) {
      return;
    }
    const status = value === '__auto' ? null : manualInterviewStatus.safeParse(value);
    if (status !== null && !status.success) return;
    const parsedStatus = status === null ? null : status.data;
    setProgress((previous) => ({ ...previous, [round]: parsedStatus }));
    setPendingProgressRound(round);
    setProgressSaveError('');
    void persistProgress(round, parsedStatus);
  }

  function retryProgress(): void {
    if (pendingProgressRound === null || isSavingAny || progressRequest.current) return;
    void persistProgress(pendingProgressRound, progress[pendingProgressRound] ?? null);
  }

  function reloadSavedProgress(): void {
    if (isSavingAny || progressRequest.current) return;
    setPendingProgressRound(null);
    setProgressSaveError('');
    void loadProgress();
  }

  function resetAnswerDraft(): void {
    setAnswerDraft(answerBaseline);
    setAnswerUnconfirmed(false);
    setAnswerSaveError('');
    setAnswerNotice('');
  }

  function resetNotesDraft(): void {
    setNotesDraft(notesBaseline);
    setNotesUnconfirmed(false);
    setNotesSaveError('');
    setNotesNotice('');
  }

  function resetProgressDraft(): void {
    setProgress(savedProgress);
    setPendingProgressRound(null);
    setProgressSaveError('');
  }

  function guardRoundAction(action: () => void): void {
    if (isBusy) return;
    if (isDirty) setPendingRoundAction({ run: action });
    else action();
  }

  function selectRound(round: InterviewRoundValue): void {
    if (round === activeRound) return;
    guardRoundAction(() => setActiveRound(round));
  }

  function openWorkspace(round: InterviewRoundValue, tab: InterviewWorkspaceTab): void {
    if (round === activeRound) {
      setActiveTabState(tab);
      return;
    }
    guardRoundAction(() => {
      setActiveRound(round);
      setActiveTabState(tab);
    });
  }

  function setActiveTab(tab: InterviewWorkspaceTab): void {
    setActiveTabState(tab);
  }

  function keepEditingRound(): void {
    setPendingRoundAction(null);
  }

  function discardRoundChanges(): void {
    if (isSavingAny) return;
    const action = pendingRoundAction?.run;
    resetProgressDraft();
    resetAnswerDraft();
    resetNotesDraft();
    setPendingRoundAction(null);
    action?.();
  }

  function guardAnswerSwitch(action: () => void): void {
    if (isSavingAny) return;
    if (answerDirty) setPendingAnswerAction({ run: action });
    else action();
  }

  function selectQuestion(key: string): void {
    if (key === selectedQuestionKey || isSavingAny) return;
    if (!questionOptions.some((question) => question.key === key)) return;
    guardAnswerSwitch(() => {
      setSelectedKeysByRound((previous) => ({ ...previous, [activeRound]: key }));
    });
  }

  function nextQuestion(): void {
    if (isSavingAny) return;
    const target = resolveNextQuestionTarget(
      activeRound,
      questionOptions,
      selectedQuestionKey,
      (round) => buildQuestionOptions(round, personalQuestions),
      (round) => selectedKeysByRound[round],
    );
    if (!target) return;
    const advance = (): void => {
      setSelectedKeysByRound((previous) => ({ ...previous, [target.round]: target.key }));
      if (target.changesRound) setActiveRound(target.round);
    };
    if (target.changesRound) {
      guardRoundAction(advance);
    } else {
      guardAnswerSwitch(advance);
    }
  }

  function keepEditingAnswer(): void {
    setPendingAnswerAction(null);
  }

  function discardAnswerChanges(): void {
    if (isSavingAny) return;
    const action = pendingAnswerAction?.run;
    resetAnswerDraft();
    setPendingAnswerAction(null);
    action?.();
  }

  function beginAddQuestion(): void {
    if (isSavingAny || questionsLoading || Boolean(questionsLoadError)) return;
    setQuestionNotice('');
    setQuestionEditor({
      mode: 'create',
      id: null,
      values: { round: activeRound, prompt: '' },
      errors: {},
      error: '',
    });
  }

  function beginEditQuestion(question: PersonalQuestion): void {
    if (isSavingAny || questionsLoading || Boolean(questionsLoadError)) return;
    setQuestionNotice('');
    setQuestionEditor({
      mode: 'edit',
      id: question.id,
      values: { round: question.round, prompt: question.prompt },
      errors: {},
      error: '',
    });
  }

  function updateQuestionEditor(prompt: string, round: InterviewRoundValue): void {
    if (!questionEditor || questionSaving || isSavingAny) return;
    setQuestionEditor({
      ...questionEditor,
      values: { prompt, round },
      errors: { ...questionEditor.errors, prompt: '' },
      error: '',
    });
  }

  function changeQuestionPrompt(prompt: string): void {
    if (!questionEditor) return;
    updateQuestionEditor(prompt, questionEditor.values.round);
  }

  function changeQuestionRound(value: string): void {
    if (!questionEditor) return;
    const parsedRound = interviewRound.safeParse(value);
    if (!parsedRound.success) return;
    updateQuestionEditor(questionEditor.values.prompt, parsedRound.data);
  }

  function cancelQuestionEditor(): void {
    if (questionSaving) return;
    setQuestionEditor(null);
  }

  async function saveQuestion(): Promise<void> {
    if (!questionEditor || isSavingAny) return;
    const parsed = personalQuestionInput.safeParse(questionEditor.values);
    if (!parsed.success) {
      setQuestionEditor({
        ...questionEditor,
        errors: fieldErrorsFrom(parsed.error.issues),
        error: 'Review the highlighted fields. Your question is retained.',
      });
      return;
    }

    setQuestionSaving(true);
    try {
      const result = questionEditor.mode === 'create'
        ? await client.createQuestion(parsed.data)
        : questionEditor.id
          ? await client.updateQuestion(questionEditor.id, parsed.data)
          : { ok: false as const, code: 'NOT_FOUND' as const, message: 'This personal question no longer exists.' };
      if (!mounted.current) return;
      if (!result.ok) {
        setQuestionEditor((previous) => previous ? { ...previous, error: result.message } : previous);
        return;
      }
      const saved = result.data;
      setPersonalQuestions((previous) => sortPersonalQuestions(
        previous.some((question) => question.id === saved.id)
          ? previous.map((question) => question.id === saved.id ? saved : question)
          : [...previous, saved],
      ));
      const savedKey = practiceQuestionKey('personal', saved.id);
      setSelectedKeysByRound((previous) => {
        const next = { ...previous };
        for (const round of interviewRounds) {
          if (next[round] === savedKey) delete next[round];
        }
        next[saved.round] = savedKey;
        return next;
      });
      setQuestionEditor(null);
      setQuestionNotice('Personal question saved locally.');
      setQuestionFocusSignal((value) => value + 1);
    } catch {
      if (mounted.current) {
        setQuestionEditor((previous) => previous
          ? { ...previous, error: 'Could not save this question. Your input is retained; retry saving.' }
          : previous);
      }
    } finally {
      if (mounted.current) setQuestionSaving(false);
    }
  }

  function requestDeleteQuestion(question: PersonalQuestion): void {
    if (isSavingAny || questionsLoading || Boolean(questionsLoadError)) return;
    setDeleteQuestionError('');
    setDeleteQuestionTarget(question);
  }

  function cancelDeleteQuestion(): void {
    if (deletingQuestion) return;
    setDeleteQuestionError('');
    setDeleteQuestionTarget(null);
  }

  async function confirmDeleteQuestion(): Promise<void> {
    if (!deleteQuestionTarget || isSavingAny) return;
    const target = deleteQuestionTarget;
    setDeletingQuestion(true);
    setDeleteQuestionError('');
    try {
      const result = await client.removeQuestion(target.id);
      if (!mounted.current) return;
      if (!result.ok) {
        setDeleteQuestionError(result.message);
        return;
      }
      setPersonalQuestions((previous) => previous.filter((question) => question.id !== target.id));
      const deletedKey = practiceQuestionKey('personal', target.id);
      setSelectedKeysByRound((previous) => {
        const next = { ...previous };
        for (const round of interviewRounds) {
          if (next[round] === deletedKey) delete next[round];
        }
        return next;
      });
      setDeleteQuestionTarget(null);
      setQuestionNotice('Personal question deleted. Its saved practice answers were removed across applications.');
      setQuestionFocusSignal((value) => value + 1);
    } catch {
      if (mounted.current) {
        setDeleteQuestionError('Could not delete this question. It remains saved; retry or cancel.');
      }
    } finally {
      if (mounted.current) setDeletingQuestion(false);
    }
  }

  function changeAnswerField(field: keyof PracticeAnswerInput, value: string): void {
    if (!selectedQuestion || answerLoading || answerLoadError || answerSaving || isSavingAny) return;
    setAnswerDraft((previous) => ({ ...previous, [field]: value }));
    setAnswerSaveError('');
    setAnswerNotice('');
  }

  async function saveAnswer(): Promise<void> {
    if (!selectedQuestion || answerLoading || answerLoadError || isSavingAny) return;
    const validation = practiceAnswerInput.safeParse(answerDraft);
    if (!validation.success) {
      setAnswerSaveError('Review the practice answer fields. Your draft is retained.');
      return;
    }
    const parsed = validation.data;
    setAnswerSaving(true);
    setAnswerSaveError('');
    setAnswerNotice('');
    setAnswerUnconfirmed(true);
    try {
      const result = await client.saveAnswer(
        application.id,
        selectedQuestion.source,
        selectedQuestion.id,
        parsed,
      );
      if (!mounted.current) return;
      if (!result.ok) {
        setAnswerSaveError(result.message);
        return;
      }
      const saved = answerInputFrom(result.data);
      setAnswerDraft(saved);
      setAnswerBaseline(saved);
      setAnswerHasSavedRecord(true);
      setAnswerUpdatedAt(result.data.updatedAt);
      setAnswerUnconfirmed(false);
      setAnswerNotice('Practice answer saved locally for this application and question.');
    } catch {
      if (mounted.current) {
        setAnswerSaveError('Could not save the practice answer. Your draft is retained; retry saving.');
      }
    } finally {
      if (mounted.current) setAnswerSaving(false);
    }
  }

  function reloadAnswer(): void {
    if (isSavingAny) return;
    setAnswerReloadToken((value) => value + 1);
  }

  function changeNotesField(field: keyof PrepNotesInput, value: string): void {
    if (notesLoading || notesLoadError || notesSaving || isSavingAny) return;
    setNotesDraft((previous) => ({ ...previous, [field]: value }));
    setNotesSaveError('');
    setNotesNotice('');
  }

  async function saveNotes(): Promise<void> {
    if (notesLoading || notesLoadError || isSavingAny) return;
    const validation = prepNotesInput.safeParse(notesDraft);
    if (!validation.success) {
      setNotesSaveError('Review the prep notes fields. Your draft is retained.');
      return;
    }
    const parsed = notesInputFrom(validation.data);
    setNotesSaving(true);
    setNotesSaveError('');
    setNotesNotice('');
    setNotesUnconfirmed(true);
    try {
      const result = await client.saveNotes(application.id, activeRound, parsed);
      if (!mounted.current) return;
      if (!result.ok) {
        setNotesSaveError(result.message);
        return;
      }
      const saved = notesInputFrom(result.data);
      setNotesDraft(saved);
      setNotesBaseline(saved);
      setNotesHasSavedRecord(true);
      setNotesUpdatedAt(result.data.updatedAt);
      setNotesUnconfirmed(false);
      setNotesNotice('Prep notes saved locally for this application and round.');
    } catch {
      if (mounted.current) {
        setNotesSaveError('Could not save prep notes. Both fields are retained; retry saving.');
      }
    } finally {
      if (mounted.current) setNotesSaving(false);
    }
  }

  function reloadNotes(): void {
    if (isSavingAny) return;
    setNotesReloadToken((value) => value + 1);
  }

  return {
    activeRound,
    activeTab,
    roundStatuses,
    progressLoading,
    progressLoadError,
    savingRound,
    pendingProgressRound,
    progressSaveError,
    interviews,
    interviewsLoading,
    interviewsError,
    personalQuestions,
    questionsLoading,
    questionsLoadError,
    questionNotice,
    questionEditor,
    questionSaving,
    deleteQuestionTarget,
    deletingQuestion,
    deleteQuestionError,
    questionFocusSignal,
    questionOptions,
    selectedQuestionKey,
    selectedQuestion,
    answerDraft,
    answerLoading,
    answerLoadError,
    answerSaving,
    answerSaveError,
    answerHasSavedRecord,
    answerUpdatedAt,
    answerNotice,
    answerDirty,
    notesDraft,
    notesLoading,
    notesLoadError,
    notesSaving,
    notesSaveError,
    notesHasSavedRecord,
    notesUpdatedAt,
    notesNotice,
    notesDirty,
    isLoading,
    isSavingAny,
    isBusy,
    isDirty,
    isRoundDiscardOpen: pendingRoundAction !== null,
    isAnswerDiscardOpen: pendingAnswerAction !== null,
    loadProgress,
    changeProgress,
    retryProgress,
    reloadSavedProgress,
    loadInterviews,
    loadQuestions,
    selectRound,
    openWorkspace,
    setActiveTab,
    keepEditingRound,
    discardRoundChanges,
    selectQuestion,
    nextQuestion,
    keepEditingAnswer,
    discardAnswerChanges,
    beginAddQuestion,
    beginEditQuestion,
    changeQuestionPrompt,
    changeQuestionRound,
    cancelQuestionEditor,
    saveQuestion,
    requestDeleteQuestion,
    cancelDeleteQuestion,
    confirmDeleteQuestion,
    dismissQuestionNotice: () => setQuestionNotice(''),
    changeAnswerField,
    saveAnswer,
    retryAnswer: saveAnswer,
    reloadAnswer,
    dismissAnswerNotice: () => setAnswerNotice(''),
    changeNotesField,
    saveNotes,
    retryNotes: saveNotes,
    reloadNotes,
    dismissNotesNotice: () => setNotesNotice(''),
  };
}
