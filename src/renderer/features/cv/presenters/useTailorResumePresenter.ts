import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { configurationLabel } from '../../../../shared/contracts/aiSettings';
import type { Application } from '../../../../shared/contracts/application';
import type {
  ResumeAiApi,
  TailorResumeRequest,
  TailoringSuggestion,
  TailoringFitContext,
} from '../../../../shared/contracts/resumeAi';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { isAiConnectionReady } from '../../settings/models/aiConnection';
import { aiSettingsClient } from '../../settings/aiSettingsClient';
import { applyTailoringSuggestionFromSnapshot } from '../models/tailoringSuggestionApply';
import { resumeAiClient } from '../resumeAiClient';
import type { CvDraftPresenter } from './useCvDraftPresenter';

export type TailorStatusTone = 'master' | 'edited' | 'saved';

export interface TailorConsentOptions {
  includeJobContext: boolean;
  includeFitAssessment: boolean;
}

export interface TailorConsentPreview {
  resumeText: string;
  position: string;
  positionRequirement: string;
  jobDescription: string;
  providerLabel: string;
  model: string;
  fitContext: TailoringFitContext | null;
}

type TailorConsentRequest = Omit<
  TailorResumeRequest,
  'includePosition' | 'includeRequirements' | 'includeJobDescription' | 'includeFitAssessment' | 'consentConfirmed'
>;

export interface TailorResumePresenter {
  text: string;
  suggestions: TailoringSuggestion[];
  appliedIds: string[];
  pendingCount: number;
  suggestionSourceLabel: string;
  statusLabel: string;
  statusTone: TailorStatusTone;
  hasSavedTailored: boolean;
  isLoading: boolean;
  isDirty: boolean;
  isSaving: boolean;
  saveError: string;
  aiConnected: boolean | null;
  isCheckingConnection: boolean;
  retryAiConnection: () => Promise<void>;
  isTailoring: boolean;
  tailorError: string;
  isConsentOpen: boolean;
  consentOptions: TailorConsentOptions;
  consentText: string;
  focusInstructions: string;
  hasGenerated: boolean;
  inputSummary: string;
  setConsentText: (value: string) => void;
  setFocusInstructions: (value: string) => void;
  consentPreview: TailorConsentPreview | null;
  canTailor: boolean;
  canSave: boolean;
  changeText: (value: string) => void;
  applySuggestion: (id: string) => void;
  applyAllPending: () => void;
  openTailorConsent: () => Promise<void>;
  closeTailorConsent: () => void;
  setConsentOption: (field: keyof TailorConsentOptions, checked: boolean) => void;
  executeTailor: () => Promise<void>;
  cancelTailor: () => void;
  reset: () => void;
  save: () => Promise<boolean>;
}

const defaultConsentOptions: TailorConsentOptions = {
  includeJobContext: true,
  includeFitAssessment: true,
};

export function useTailorResumePresenter(
  application: Application,
  draft: CvDraftPresenter,
  onGuardChange?: (guard: ActivityGuard) => void,
  resumeAi: ResumeAiApi = resumeAiClient,
): TailorResumePresenter {
  const {
    draft: savedDraft,
    baseCv,
    selectedMaster,
    isLoading: isDraftLoading,
    isLoadingMaster,
    isSaving,
    isSelectingMaster,
    isDeleting,
    saveError,
    saveContent,
  } = draft;
  const savedContent = savedDraft?.content ?? null;
  const savedUpdatedAt = savedDraft?.updatedAt ?? null;
  const masterContent = baseCv?.content ?? '';
  const masterKey = `${selectedMaster?.id ?? ''}:${selectedMaster?.revision ?? ''}`;
  const loaded = !isDraftLoading && !isLoadingMaster;

  const [text, setText] = useState('');
  const textRef = useRef(text);
  textRef.current = text;
  const [consentText, setConsentText] = useState('');
  const [focusInstructions, setFocusInstructions] = useState('');
  const [hasGenerated, setHasGenerated] = useState(false);
  const [inputSummary, setInputSummary] = useState('');
  const [suggestions, setSuggestions] = useState<TailoringSuggestion[]>([]);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [suggestionSourceLabel, setSuggestionSourceLabel] = useState('');
  const [suggestionResumeText, setSuggestionResumeText] = useState('');
  const [aiConnected, setAiConnected] = useState<boolean | null>(null);
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);
  const connectionTokenRef = useRef(0);
  const [isTailoring, setIsTailoring] = useState(false);
  const [tailorError, setTailorError] = useState('');
  const [isConsentOpen, setIsConsentOpen] = useState(false);
  const [consentOptions, setConsentOptions] = useState<TailorConsentOptions>(defaultConsentOptions);
  const [consentRequest, setConsentRequest] = useState<TailorConsentRequest | null>(null);
  const [consentPreview, setConsentPreview] = useState<TailorConsentPreview | null>(null);
  const appRef = useRef(application.id);
  const loadedRef = useRef(false);
  const masterKeyRef = useRef('');
  const masterContentRef = useRef('');
  const savedUpdatedAtRef = useRef<string | null>(null);
  const requestTokenRef = useRef(0);
  const isMountedRef = useRef(true);
  const isTailoringRef = useRef(false);
  const fitContext: TailoringFitContext | null = draft.fitAssessment?.status === 'assessed'
    ? { strengths: draft.fitAssessment.strengths.map(item => item.summary), gaps: draft.fitAssessment.gaps.map(item => item.summary) }
    : null;
  const contextKey = JSON.stringify([application.id, masterKey, masterContent, application.position, application.positionRequirement, application.jobDescription, fitContext]);
  const contextRef = useRef(contextKey);
  const liveContextRef = useRef(contextKey);
  liveContextRef.current = contextKey;
  useLayoutEffect(() => {
    if (contextRef.current === contextKey) return;
    contextRef.current = contextKey;
    invalidatePendingWork();
    setIsConsentOpen(false);
    setConsentRequest(null);
    setConsentPreview(null);
    setInputSummary('');
    setSuggestions([]);
    setAppliedIds([]);
  }, [contextKey]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      requestTokenRef.current += 1;
      if (isTailoringRef.current) void resumeAi.cancel().catch(() => undefined);
    };
  }, [resumeAi]);

  function invalidatePendingWork(): void {
    requestTokenRef.current += 1;
    if (isTailoringRef.current) {
      isTailoringRef.current = false;
      setIsTailoring(false);
      void resumeAi.cancel().catch(() => undefined);
    }
  }

  const retryAiConnection = useCallback(async (): Promise<void> => {
    const token = ++connectionTokenRef.current;
    setIsCheckingConnection(true);
    try {
      const result = await aiSettingsClient.read();
      if (isMountedRef.current && token === connectionTokenRef.current) {
        setAiConnected(result.ok ? isAiConnectionReady(result.data) : false);
      }
    } catch {
      if (isMountedRef.current && token === connectionTokenRef.current) setAiConnected(false);
    } finally {
      if (isMountedRef.current && token === connectionTokenRef.current) setIsCheckingConnection(false);
    }
  }, []);

  useEffect(() => {
    void retryAiConnection();
    const refresh = () => { void retryAiConnection(); };
    window.addEventListener('focus', refresh);
    return () => {
      connectionTokenRef.current += 1;
      window.removeEventListener('focus', refresh);
    };
  }, [retryAiConnection]);

  useLayoutEffect(() => {
    if (appRef.current === application.id) return;
    appRef.current = application.id;
    invalidatePendingWork();
    loadedRef.current = false;
    masterKeyRef.current = '';
    masterContentRef.current = '';
    savedUpdatedAtRef.current = null;
    setText('');
    setHasGenerated(false);
    setInputSummary('');
    setConsentText('');
    setFocusInstructions('');
    setSuggestions([]);
    setAppliedIds([]);
    setSuggestionSourceLabel('');
    setTailorError('');
    setIsConsentOpen(false);
    setConsentRequest(null);
    setConsentPreview(null);
  }, [application.id]);

  useEffect(() => {
    if (!loaded) return;
    if (!loadedRef.current) {
      loadedRef.current = true;
      masterKeyRef.current = masterKey;
      masterContentRef.current = masterContent;
      savedUpdatedAtRef.current = savedUpdatedAt;
      setText(savedContent ?? masterContent);
      setSuggestions([]);
      setAppliedIds([]);
      setSuggestionSourceLabel('');
      return;
    }
    if (savedContent !== null && savedUpdatedAt !== savedUpdatedAtRef.current) {
      savedUpdatedAtRef.current = savedUpdatedAt;
      invalidatePendingWork();
      setText(savedContent);
      setSuggestions([]);
      setAppliedIds([]);
      setSuggestionSourceLabel('');
      setTailorError('');
      setIsConsentOpen(false);
      setConsentRequest(null);
      setConsentPreview(null);
    }
    const masterChanged = masterKeyRef.current !== masterKey
      || masterContentRef.current !== masterContent;
    if (!masterChanged) return;
    const wasFollowingMaster = textRef.current === masterContentRef.current;
    masterKeyRef.current = masterKey;
    masterContentRef.current = masterContent;
    invalidatePendingWork();
    setSuggestions([]);
    setAppliedIds([]);
    setSuggestionSourceLabel('');
    setTailorError('');
    setIsConsentOpen(false);
    setConsentRequest(null);
    setConsentPreview(null);
    if (savedContent === null) {
      if (wasFollowingMaster) setText(masterContent);
      else setTailorError('The selected master changed. Your unsaved edits were kept. Use Reset to load the selected master.');
    }
  }, [loaded, savedContent, savedUpdatedAt, masterContent, masterKey]);

  const baseBusy = isDraftLoading || isLoadingMaster || isSaving || isSelectingMaster || isDeleting;
  const isBusy = baseBusy || isTailoring;
  const baseline = savedContent ?? masterContent;
  const isDirty = loaded && text !== baseline;
  const hasSavedTailored = savedContent !== null;

  let statusTone: TailorStatusTone = 'edited';
  let statusLabel = 'Draft';
  if (savedContent !== null && text === savedContent) {
    statusTone = 'saved';
    statusLabel = 'Saved tailored';
  } else if (savedContent === null && loaded && text === masterContent) {
    statusTone = 'master';
    statusLabel = 'Master: ' + (selectedMaster?.title ?? 'Not selected');
  }

  useLayoutEffect(() => {
    onGuardChange?.({ isBusy, isDirty });
  }, [isBusy, isDirty, onGuardChange]);

  useEffect(() => () => {
    onGuardChange?.({ isBusy: false, isDirty: false });
  }, [onGuardChange]);

  const pendingCount = suggestions.filter((suggestion) => !appliedIds.includes(suggestion.id)).length;
  const canTailor = loaded && !isBusy && aiConnected === true && text.trim().length > 0;
  const canSave = loaded && !isBusy && text.trim().length > 0
    && !(savedContent !== null && text === savedContent);

  function clearSuggestions(): void {
    setSuggestions([]);
    setAppliedIds([]);
    setSuggestionSourceLabel('');
    setInputSummary('');
    setSuggestionResumeText('');
  }

  function closeConsent(): void {
    requestTokenRef.current += 1;
    setIsConsentOpen(false);
    setConsentRequest(null);
    setConsentPreview(null);
  }

  function changeText(value: string): void {
    if (isBusy) return;
    requestTokenRef.current += 1;
    setText(value);
    setInputSummary('');
    setTailorError('');
    if (suggestions.length > 0 || appliedIds.length > 0) clearSuggestions();
    if (isConsentOpen) closeConsent();
  }

  async function openTailorConsent(): Promise<void> {
    if (isBusy || !loaded) return;
    if (!text.trim()) {
      setTailorError('Add resume text to the Tailoring Pane before generating suggestions.');
      return;
    }
    const token = ++requestTokenRef.current;
    const paneSnapshot = text;
    const openingContext = contextKey;
    setTailorError('');
    try {
      const settings = await aiSettingsClient.read();
      if (!isMountedRef.current || token !== requestTokenRef.current || textRef.current !== paneSnapshot || liveContextRef.current !== openingContext) return;
      if (!settings.ok) {
        setAiConnected(false);
        setTailorError(settings.message);
        return;
      }
      const connected = isAiConnectionReady(settings.data);
      setAiConnected(connected);
      const configuration = settings.data.configurations.find(
        (item) => item.id === settings.data.activeId,
      );
      if (!configuration?.model || !connected) {
        setTailorError('Choose a ready, active AI provider and model in Settings.');
        return;
      }
      const masterId = selectedMaster?.id ?? null;
      const masterRevision = selectedMaster?.revision ?? null;
      const resumeText = paneSnapshot;
      const previewContext = {
        configuration,
        settingsRevision: settings.data.revision,
        masterId,
        masterRevision,
        resumeText,
        position: application.position,
        positionRequirement: application.positionRequirement,
        jobDescription: application.jobDescription,
      };
      setConsentRequest({
        applicationId: application.id,
        masterId,
        masterRevision,
        resumeText,
        previewContext,
      });
      setConsentPreview({
        resumeText,
        position: application.position,
        positionRequirement: application.positionRequirement,
        jobDescription: application.jobDescription,
        fitContext,
        providerLabel: configurationLabel(configuration),
        model: configuration.model,
      });
      setConsentText(paneSnapshot);
      setFocusInstructions('');
      setConsentOptions(defaultConsentOptions);
      setIsConsentOpen(true);
    } catch {
      if (isMountedRef.current && token === requestTokenRef.current) {
        setAiConnected(false);
        setTailorError('Could not read the active AI configuration. Nothing was sent.');
      }
    }
  }

  async function executeTailor(): Promise<void> {
    if (isTailoringRef.current || isTailoring || !consentRequest) return;
    const preview = consentRequest.previewContext;
    const contextMatches = (selectedMaster?.id ?? null) === consentRequest.masterId
      && (selectedMaster?.revision ?? null) === consentRequest.masterRevision
      && text === consentRequest.resumeText
      && application.id === consentRequest.applicationId
      && preview.resumeText === consentRequest.resumeText
      && preview.position === application.position
      && preview.positionRequirement === application.positionRequirement
      && preview.jobDescription === application.jobDescription;
    if (!contextMatches) {
      closeConsent();
      setTailorError('The request changed. Open a new AI preview.');
      return;
    }
    if (baseBusy || !isConsentOpen || !consentText.trim() || consentText.length > 60000 || focusInstructions.length > 2000) {
      setTailorError('Add resume text within 60,000 characters and focus instructions within 2,000 characters.');
      return;
    }
    const options = consentOptions;
    const includedFit = options.includeFitAssessment ? consentPreview?.fitContext ?? null : null;
    const request: TailorResumeRequest = {
      ...consentRequest,
      resumeText: consentText,
      includePosition: options.includeJobContext,
      includeRequirements: options.includeJobContext,
      includeJobDescription: options.includeJobContext,
      includeFitAssessment: includedFit !== null,
      fitContext: includedFit,
      focusInstructions,
      previewContext: { ...preview, resumeText: consentText, fitContext: includedFit, focusInstructions },
      consentConfirmed: true,
    };
    const usedInputs = ['Tailoring Pane text'];
    if (options.includeJobContext && [preview.position, preview.positionRequirement, preview.jobDescription].some(value => value.trim())) usedInputs.push('job description & key requirements (including role title)');
    if (includedFit) usedInputs.push('fit assessment strengths & gaps');
    if (focusInstructions.trim()) usedInputs.push('focus instructions');
    if (consentText !== text) {
      textRef.current = consentText;
      setText(consentText);
      clearSuggestions();
    }
    setInputSummary('');
    closeConsent();
    const token = ++requestTokenRef.current;
    isTailoringRef.current = true;
    setIsTailoring(true);
    setTailorError('');
    try {
      const result = await resumeAi.tailorResume(request);
      if (!isMountedRef.current || token !== requestTokenRef.current || liveContextRef.current !== contextKey || textRef.current !== request.resumeText) return;
      if (!result.ok) {
        setTailorError(result.message);
        return;
      }
      setSuggestionResumeText(request.resumeText);
      setHasGenerated(true);
      setInputSummary('Inputs used: ' + usedInputs.join('; ') + '.');
      setSuggestions(result.data.suggestions);
      setAppliedIds([]);
      setSuggestionSourceLabel(`${result.data.providerLabel} — ${result.data.model}`);
    } catch {
      if (isMountedRef.current && token === requestTokenRef.current) {
        setTailorError('AI tailoring failed. Your resume text was kept.');
      }
    } finally {
      if (isMountedRef.current && token === requestTokenRef.current) {
        isTailoringRef.current = false;
        setIsTailoring(false);
      }
    }
  }

  function cancelTailor(): void {
    if (!isTailoring) return;
    requestTokenRef.current += 1;
    isTailoringRef.current = false;
    setIsTailoring(false);
    setTailorError('Tailoring was canceled. The request may already have reached the provider.');
    void resumeAi.cancel().catch(() => undefined);
  }

  function applySuggestion(id: string): void {
    if (isBusy || appliedIds.includes(id)) return;
    const suggestion = suggestions.find((item) => item.id === id);
    if (!suggestion) return;
    const previousEdits = appliedIds.flatMap(appliedId => suggestions.filter(item => item.id === appliedId));
    const updated = applyTailoringSuggestionFromSnapshot(suggestion, suggestionResumeText, text, previousEdits);
    if (updated === text) {
      setTailorError('This suggestion no longer matches the text. Generate fresh suggestions or edit the text manually.');
      return;
    }
    if (updated.length > 60000) {
      setTailorError('This edit exceeds the 60,000-character draft limit. Shorten the text before applying it.');
      return;
    }
    setText(updated);
    setTailorError('');
    setAppliedIds((previous) => previous.includes(id) ? previous : [...previous, id]);
  }

  function applyAllPending(): void {
    if (isBusy) return;
    const pending = suggestions.filter((suggestion) => !appliedIds.includes(suggestion.id));
    if (pending.length === 0) return;
    let updated = text;
    const newlyApplied: string[] = [];
    const previousEdits = appliedIds.flatMap(appliedId => suggestions.filter(item => item.id === appliedId));
    for (const suggestion of pending) {
      const next = applyTailoringSuggestionFromSnapshot(suggestion, suggestionResumeText, updated, previousEdits);
      if (next !== updated && next.length <= 60000) {
        updated = next;
        newlyApplied.push(suggestion.id);
        previousEdits.push(suggestion);
      }
    }
    setText(updated);
    setAppliedIds((previous) => [...previous, ...newlyApplied]);
    setTailorError(newlyApplied.length === pending.length ? '' : 'Some suggestions no longer match or exceed the draft limit. Review the remaining edits.');
  }

  function reset(): void {
    if (isBusy) return;
    setText(masterContent);
    setInputSummary('');
    if (suggestionResumeText === masterContent) setAppliedIds([]);
    else clearSuggestions();
    setTailorError('');
    if (isConsentOpen) closeConsent();
  }

  async function save(): Promise<boolean> {
    if (isSaving || isDraftLoading || isLoadingMaster || isSelectingMaster || isDeleting || isTailoring) {
      return false;
    }
    if (!text.trim()) return false;
    return saveContent(text);
  }

  return {
    text,
    suggestions,
    appliedIds,
    pendingCount,
    suggestionSourceLabel,
    statusLabel,
    statusTone,
    hasSavedTailored,
    isLoading: !loaded,
    isDirty,
    isSaving,
    saveError,
    aiConnected,
    isCheckingConnection,
    retryAiConnection,
    isTailoring,
    tailorError,
    isConsentOpen,
    consentOptions,
    consentText,
    focusInstructions,
    hasGenerated,
    inputSummary,
    setConsentText,
    setFocusInstructions,
    consentPreview,
    canTailor,
    canSave,
    changeText,
    applySuggestion,
    applyAllPending,
    openTailorConsent,
    closeTailorConsent: () => {
      if (!isTailoring) closeConsent();
    },
    setConsentOption: (field, checked) => {
      setConsentOptions((previous) => ({ ...previous, [field]: checked }));
    },
    executeTailor,
    cancelTailor,
    reset,
    save,
  };
}
