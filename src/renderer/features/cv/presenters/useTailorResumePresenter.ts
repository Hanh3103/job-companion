import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { configurationLabel } from '../../../../shared/contracts/aiSettings';
import type { Application } from '../../../../shared/contracts/application';
import type {
  ResumeAiApi,
  TailorResumeRequest,
  TailoringSuggestion,
} from '../../../../shared/contracts/resumeAi';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { isAiConnectionReady } from '../../settings/models/aiConnection';
import { aiSettingsClient } from '../../settings/aiSettingsClient';
import { applyTailoringSuggestion } from '../models/tailoringSuggestionApply';
import { resumeAiClient } from '../resumeAiClient';
import type { CvDraftPresenter } from './useCvDraftPresenter';

export type TailorStatusTone = 'master' | 'edited' | 'saved';

export interface TailorConsentOptions {
  includePosition: boolean;
  includeRequirements: boolean;
  includeJobDescription: boolean;
}

export interface TailorConsentPreview {
  resumeText: string;
  position: string;
  positionRequirement: string;
  jobDescription: string;
  providerLabel: string;
  model: string;
}

type TailorConsentRequest = Omit<
  TailorResumeRequest,
  'includePosition' | 'includeRequirements' | 'includeJobDescription' | 'consentConfirmed'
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
  includePosition: true,
  includeRequirements: true,
  includeJobDescription: true,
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
  const [suggestions, setSuggestions] = useState<TailoringSuggestion[]>([]);
  const [appliedIds, setAppliedIds] = useState<string[]>([]);
  const [suggestionSourceLabel, setSuggestionSourceLabel] = useState('');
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
  let statusLabel = 'Edited draft';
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
  const canTailor = loaded && !isBusy && aiConnected === true && Boolean(selectedMaster) && masterContent.trim().length > 0;
  const canSave = loaded && !isBusy && text.trim().length > 0
    && !(savedContent !== null && text === savedContent);

  function clearSuggestions(): void {
    setSuggestions([]);
    setAppliedIds([]);
    setSuggestionSourceLabel('');
  }

  function closeConsent(): void {
    requestTokenRef.current += 1;
    setIsConsentOpen(false);
    setConsentRequest(null);
    setConsentPreview(null);
  }

  function changeText(value: string): void {
    if (isBusy) return;
    setText(value);
    setTailorError('');
    if (suggestions.length > 0 || appliedIds.length > 0) clearSuggestions();
    if (isConsentOpen) closeConsent();
  }

  async function openTailorConsent(): Promise<void> {
    if (isBusy || !loaded) return;
    if (!selectedMaster || !masterContent.trim()) {
      setTailorError('Select a master resume with reviewed text before generating suggestions.');
      return;
    }
    const token = ++requestTokenRef.current;
    setTailorError('');
    try {
      const settings = await aiSettingsClient.read();
      if (!isMountedRef.current || token !== requestTokenRef.current) return;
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
      const resumeText = masterContent;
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
        providerLabel: configurationLabel(configuration),
        model: configuration.model,
      });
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
    if (isTailoring || !consentRequest) return;
    const preview = consentRequest.previewContext;
    const contextMatches = selectedMaster?.id === consentRequest.masterId
      && (selectedMaster?.revision ?? null) === consentRequest.masterRevision
      && masterContent === consentRequest.resumeText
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
    const request = consentRequest;
    const options = consentOptions;
    closeConsent();
    const token = ++requestTokenRef.current;
    isTailoringRef.current = true;
    setIsTailoring(true);
    setTailorError('');
    try {
      const result = await resumeAi.tailorResume({
        ...request,
        includePosition: options.includePosition,
        includeRequirements: options.includeRequirements,
        includeJobDescription: options.includeJobDescription,
        consentConfirmed: true,
      });
      if (!isMountedRef.current || token !== requestTokenRef.current) return;
      if (!result.ok) {
        setTailorError(result.message);
        return;
      }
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
    const updated = applyTailoringSuggestion(suggestion, text);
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
    for (const suggestion of pending) {
      const next = applyTailoringSuggestion(suggestion, updated);
      if (next !== updated && next.length <= 60000) {
        updated = next;
        newlyApplied.push(suggestion.id);
      }
    }
    setText(updated);
    setAppliedIds((previous) => [...previous, ...newlyApplied]);
    setTailorError(newlyApplied.length === pending.length ? '' : 'Some suggestions no longer match or exceed the draft limit. Review the remaining edits.');
  }

  function reset(): void {
    if (isBusy) return;
    setText(masterContent);
    setAppliedIds([]);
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
