import { useCallback, useEffect, useRef, useState } from 'react';
import { configurationLabel } from '../../../../shared/contracts/aiSettings';
import type { Application } from '../../../../shared/contracts/application';
import type {
  FitAssessmentRequest,
  FitAssessmentResponse,
  ResumeAiApi,
} from '../../../../shared/contracts/resumeAi';
import type { MasterResume, MasterSummary, ResumeLibraryApi } from '../../../../shared/contracts/resumeLibrary';
import { resumeLibraryClient } from '../resumeLibraryClient';
import {
  cvDraftInput,
  emptyCvDraft,
  type ResumeText,
  type CvApi,
  type CvDraft,
  type CvDraftInput,
} from '../../../../shared/contracts/cv';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { isAiConnectionReady } from '../../settings/models/aiConnection';
import { aiSettingsClient } from '../../settings/aiSettingsClient';
import { cvClient } from '../cvClient';
import { resumeAiClient } from '../resumeAiClient';

export interface FitConsentOptions {
  includePosition: boolean;
  includeRequirements: boolean;
  includeJobDescription: boolean;
}

export interface FitConsentPreview {
  applicationId: string;
  masterId: string;
  masterTitle: string;
  resumeText: string;
  position: string;
  positionRequirement: string;
  jobDescription: string;
  providerLabel: string;
  model: string;
}

type FitConsentRequest = Omit<
  FitAssessmentRequest,
  'includePosition' | 'includeRequirements' | 'includeJobDescription' | 'consentConfirmed'
>;

export interface CvDraftPresenter {
  selectedMaster: MasterResume | null;
  masterOptions: MasterSummary[];
  isSelectingMaster: boolean;
  isLoadingMaster: boolean;
  reloadMasterSelection: () => Promise<void>;
  isMasterUnconfirmed: boolean;
  selectionError: string;
  masterOptionsError: string;
  selectMaster: (id: string | null) => Promise<void>;
  draft: CvDraft | null;
  baseCv: ResumeText | null;
  fitAssessment: FitAssessmentResponse | null;
  fitError: string;
  isAssessingFit: boolean;
  isFitConsentOpen: boolean;
  fitConsentOptions: FitConsentOptions;
  fitConsentPreview: FitConsentPreview | null;
  fitInputText: string;
  fitFocusInstructions: string;
  fitInputSummary: string;
  setFitInputText: (value: string) => void;
  setFitFocusInstructions: (value: string) => void;
  aiConnected: boolean | null;
  isEditing: boolean;
  formValues: CvDraftInput;
  isLoading: boolean;
  isSaving: boolean;
  isDeleting: boolean;
  isDeleteDialogOpen: boolean;
  loadError: string;
  saveError: string;
  deleteError: string;
  notice: string;
  load: () => Promise<void>;
  openFitConsent: () => Promise<void>;
  closeFitConsent: () => void;
  setFitConsentOption: (field: keyof FitConsentOptions, checked: boolean) => void;
  executeFitAssessment: () => Promise<void>;
  cancelFitAssessment: () => void;
  clearFitAssessment: () => void;
  startCreating: () => void;
  startEditing: () => void;
  cancelEditing: () => void;
  copyFromBaseCv: () => void;
  changeField: <K extends keyof CvDraftInput>(field: K, value: CvDraftInput[K]) => void;
  save: () => Promise<void>;
  saveContent: (content: string) => Promise<boolean>;
  requestDelete: () => void;
  confirmDelete: () => Promise<void>;
  cancelDelete: () => void;
  dismissNotice: () => void;
}

const defaultFitConsentOptions: FitConsentOptions = {
  includePosition: true,
  includeRequirements: true,
  includeJobDescription: true,
};

export function useCvDraftPresenter(
  application: Application,
  onGuardChange?: (guard: ActivityGuard) => void,
  client: CvApi = cvClient,
  library: ResumeLibraryApi = resumeLibraryClient,
  resumeAi: ResumeAiApi = resumeAiClient,
): CvDraftPresenter {
  const [selectedMaster, setSelectedMaster] = useState<MasterResume | null>(null);
  const [masterOptions, setMasterOptions] = useState<MasterSummary[]>([]);
  const [isSelectingMaster, setIsSelectingMaster] = useState(false);
  const [isLoadingMaster, setIsLoadingMaster] = useState(true);
  const [isMasterUnconfirmed, setIsMasterUnconfirmed] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  const [masterOptionsError, setMasterOptionsError] = useState('');
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [baseCv, setBaseCv] = useState<ResumeText | null>(null);
  const [fitAssessment, setFitAssessment] = useState<FitAssessmentResponse | null>(null);
  const [fitError, setFitError] = useState('');
  const [fitInputText, setFitInputText] = useState('');
  const [fitFocusInstructions, setFitFocusInstructions] = useState('');
  const [fitInputSummary, setFitInputSummary] = useState('');
  const [isAssessingFit, setIsAssessingFit] = useState(false);
  const [isFitConsentOpen, setIsFitConsentOpen] = useState(false);
  const [fitConsentOptions, setFitConsentOptions] = useState<FitConsentOptions>(defaultFitConsentOptions);
  const [fitConsentRequest, setFitConsentRequest] = useState<FitConsentRequest | null>(null);
  const [fitConsentPreview, setFitConsentPreview] = useState<FitConsentPreview | null>(null);
  const [aiConnected, setAiConnected] = useState<boolean | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [formValues, setFormValues] = useState<CvDraftInput>(() => emptyCvDraft({
    targetRole: application.position,
    language: application.requiredLanguages[0] ?? 'English',
  }));
  const [savedSnapshot, setSavedSnapshot] = useState<CvDraftInput>(formValues);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [notice, setNotice] = useState('');
  const isBusyRef = useRef(false);
  const draftRead = useRef(0);
  const masterRead = useRef(0);
  const fitRequestToken = useRef(0);
  const isAssessingFitRef = useRef(false);
  const isMountedRef = useRef(true);
  const fitContextKey = [
    application.id,
    application.position,
    application.positionRequirement,
    application.jobDescription,
    selectedMaster?.id ?? '',
    selectedMaster?.revision ?? '',
    baseCv?.content ?? '',
  ].join('\u0000');
  const fitContextRef = useRef(fitContextKey);
  const liveFitContextRef = useRef(fitContextKey);
  liveFitContextRef.current = fitContextKey;
  const isBusy = isSaving || isDeleting || isSelectingMaster || isLoading || isLoadingMaster || isAssessingFit;
  const isDirty = isMasterUnconfirmed || (isEditing && JSON.stringify(formValues) !== JSON.stringify(savedSnapshot));

  useEffect(() => {
    onGuardChange?.({ isBusy, isDirty });
  }, [isBusy, isDirty, onGuardChange]);

  useEffect(() => () => {
    onGuardChange?.({ isBusy: false, isDirty: false });
  }, [onGuardChange]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      fitRequestToken.current += 1;
      if (isAssessingFitRef.current) void resumeAi.cancel().catch(() => undefined);
    };
  }, [resumeAi]);

  useEffect(() => {
    let active = true;
    void aiSettingsClient.read()
      .then((result) => {
        if (active) setAiConnected(result.ok ? isAiConnectionReady(result.data) : false);
      })
      .catch(() => {
        if (active) setAiConnected(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (fitContextRef.current === fitContextKey) return;
    fitContextRef.current = fitContextKey;
    fitRequestToken.current += 1;
    if (isAssessingFitRef.current) {
      isAssessingFitRef.current = false;
      setIsAssessingFit(false);
      void resumeAi.cancel().catch(() => undefined);
    }
    setFitAssessment(null); setFitInputSummary('');
    setFitError('');
    setIsFitConsentOpen(false);
    setFitConsentRequest(null);
    setFitConsentPreview(null);
  }, [fitContextKey, resumeAi]);

  const load = useCallback(async (): Promise<void> => {
    const generation = ++draftRead.current;
    setIsLoading(true);
    setLoadError('');
    try {
      const result = await client.getDraft(application.id);
      if (generation !== draftRead.current) return;
      if (!result.ok) { setLoadError(result.message); return; }
      setDraft(result.data);
      setIsEditing(false);
      if (result.data) {
        const snapshot: CvDraftInput = {
          title: result.data.title, targetRole: result.data.targetRole, language: result.data.language,
          content: result.data.content, notes: result.data.notes,
        };
        setFormValues(snapshot);
        setSavedSnapshot(snapshot);
      }
    } catch {
      if (generation === draftRead.current) setLoadError('Cannot load the saved CV draft. Retry loading it.');
    } finally {
      if (generation === draftRead.current) setIsLoading(false);
    }
  }, [application.id, client]);

  const reloadMasterSelection = useCallback(async (): Promise<void> => {
    const generation = ++masterRead.current;
    setIsLoadingMaster(true);
    setSelectionError('');
    setMasterOptionsError('');
    const unavailable = () => ({ ok: false as const, code: 'STORAGE' as const, message: 'Cannot load saved masters. Retry loading the selection.' });
    try {
      const [selection, options] = await Promise.all([
        library.getSelection(application.id).catch(unavailable),
        library.listMasters().catch(unavailable),
      ]);
      if (generation !== masterRead.current) return;
      if (options.ok) setMasterOptions(options.data);
      if (selection.ok) {
        setSelectedMaster(selection.data);
        setBaseCv(selection.data ? { content: selection.data.text, notes: selection.data.notes, updatedAt: selection.data.updatedAt } : null);
        setFitAssessment(null); setFitInputSummary('');
        setIsMasterUnconfirmed(false);
      }
      if (!selection.ok) setSelectionError(selection.message);
      if (!options.ok) setMasterOptionsError(options.message);
    } catch {
      if (generation === masterRead.current) setSelectionError('Cannot load saved masters. Your draft editor is unchanged; retry loading the selection.');
    } finally {
      if (generation === masterRead.current) setIsLoadingMaster(false);
    }
  }, [application.id, library]);

  useEffect(() => { void load(); return () => { draftRead.current += 1; }; }, [load]);
  useEffect(() => { void reloadMasterSelection(); return () => { masterRead.current += 1; }; }, [reloadMasterSelection]);

  async function selectMaster(id: string | null): Promise<void> {
    if (isBusyRef.current || isLoading || isLoadingMaster || isEditing || isMasterUnconfirmed
      || selectionError || isAssessingFit) return;
    isBusyRef.current = true;
    setIsSelectingMaster(true);
    setSelectionError('');
    setIsMasterUnconfirmed(true);
    setFitAssessment(null); setFitInputSummary('');
    try {
      const result = await library.select({ applicationId: application.id, masterId: id });
      if (!result.ok) { setSelectionError(result.message); return; }
      setSelectedMaster(result.data);
      setBaseCv(result.data ? { content: result.data.text, notes: result.data.notes, updatedAt: result.data.updatedAt } : null);
      setIsMasterUnconfirmed(false);
      setNotice(result.data ? 'Master selection saved. Existing draft and upload are unchanged.' : 'Master selection cleared. Existing draft and upload are unchanged.');
    } catch {
      setSelectionError('The selection could not be confirmed. Reload the saved selection before continuing.');
    } finally {
      isBusyRef.current = false;
      setIsSelectingMaster(false);
    }
  }

  function closeFitConsent(): void {
    if (isAssessingFit) return;
    fitRequestToken.current += 1;
    setIsFitConsentOpen(false);
    setFitConsentRequest(null);
    setFitConsentPreview(null);
  }

  async function openFitConsent(): Promise<void> {
    if (isMasterUnconfirmed || isSelectingMaster || isLoadingMaster || selectionError || isAssessingFit) {
      return;
    }
    if (!selectedMaster || !baseCv?.content.trim()) {
      setFitError('Select a master resume with reviewed text before running fit assessment.');
      return;
    }
    const hasRequirements = application.positionRequirement.trim().length > 0;
    const hasDescription = application.jobDescription.trim().length > 0;
    if (!hasRequirements && !hasDescription) {
      setFitError('Add saved position requirements or a job description before running fit assessment.');
      return;
    }
    const token = ++fitRequestToken.current;
    const openingContext = fitContextKey;
    setFitError('');
    try {
      const settings = await aiSettingsClient.read();
      if (!isMountedRef.current || token !== fitRequestToken.current || liveFitContextRef.current !== openingContext) return;
      if (!settings.ok) {
        setFitError(settings.message);
        return;
      }
      if (!isAiConnectionReady(settings.data)) {
        setFitError('Choose a ready, active AI provider and model in Settings.');
        return;
      }
      const configuration = settings.data.configurations.find(
        (item) => item.id === settings.data.activeId,
      );
      if (!configuration?.model) {
        setFitError('Choose a ready, active AI provider and model in Settings.');
        return;
      }
      const request: FitConsentRequest = {
        applicationId: application.id,
        masterId: selectedMaster.id,
        masterRevision: selectedMaster.revision,
        resumeText: baseCv.content,
        previewContext: {
          configuration,
          settingsRevision: settings.data.revision,
          masterId: selectedMaster.id,
          masterRevision: selectedMaster.revision,
          resumeText: baseCv.content,
          position: application.position,
          positionRequirement: application.positionRequirement,
          jobDescription: application.jobDescription,
        },
      };
      setFitConsentRequest(request);
      setFitConsentPreview({
        applicationId: application.id,
        masterId: selectedMaster.id,
        masterTitle: selectedMaster.title,
        resumeText: baseCv.content,
        position: application.position,
        positionRequirement: application.positionRequirement,
        jobDescription: application.jobDescription,
        providerLabel: configurationLabel(configuration),
        model: configuration.model,
      });
      setFitConsentOptions(defaultFitConsentOptions);
      setFitInputText(baseCv.content);
      setFitFocusInstructions('');
      setIsFitConsentOpen(true);
    } catch {
      if (isMountedRef.current && token === fitRequestToken.current) {
        setFitError('Could not read the active AI configuration. Nothing was sent.');
      }
    }
  }

  async function executeFitAssessment(): Promise<void> {
    if (isAssessingFitRef.current || isAssessingFit || !fitConsentRequest || !isFitConsentOpen) return;
    const request = fitConsentRequest;
    const preview = request.previewContext;
    const contextMatches = selectedMaster?.id === request.masterId
      && selectedMaster?.revision === request.masterRevision
      && baseCv?.content === request.resumeText
      && application.id === request.applicationId
      && preview.resumeText === request.resumeText
      && preview.position === application.position
      && preview.positionRequirement === application.positionRequirement
      && preview.jobDescription === application.jobDescription;
    if (!contextMatches) {
      closeFitConsent();
      setFitError('The request changed. Open a new AI preview.');
      return;
    }
    if (!fitInputText.trim() || fitInputText.length > 60000 || fitFocusInstructions.length > 2000) {
      setFitError('Add resume text within 60,000 characters and evaluation focus within 2,000 characters.');
      return;
    }
    const includePosition = fitConsentOptions.includePosition
      && preview.position.trim().length > 0;
    const includeRequirements = fitConsentOptions.includeRequirements
      && preview.positionRequirement.trim().length > 0;
    const includeJobDescription = fitConsentOptions.includeJobDescription
      && preview.jobDescription.trim().length > 0;
    if (!includeRequirements && !includeJobDescription) {
      setFitError('Include non-empty saved position requirements or job description for fit assessment.');
      return;
    }
    closeFitConsent();
    const token = ++fitRequestToken.current;
    isAssessingFitRef.current = true;
    setIsAssessingFit(true);
    setFitError('');
    try {
      const result = await resumeAi.assessFit({
        ...request,
        masterResumeText: request.resumeText,
        resumeText: fitInputText,
        focusInstructions: fitFocusInstructions,
        previewContext: { ...preview, masterResumeText: request.resumeText, resumeText: fitInputText, focusInstructions: fitFocusInstructions },
        includePosition,
        includeRequirements,
        includeJobDescription,
        consentConfirmed: true,
      });
      if (!isMountedRef.current || token !== fitRequestToken.current || liveFitContextRef.current !== fitContextKey) return;
      if (!result.ok) {
        setFitError(result.message);
        return;
      }
      setFitAssessment(result.data);
      const used = ['selected master: ' + (fitConsentPreview?.masterTitle ?? selectedMaster?.title ?? 'resume')];
      if (fitInputText !== request.resumeText) used.push('resume edits for this assessment only');
      if (includePosition) used.push('role title');
      if (includeRequirements) used.push('key requirements');
      if (includeJobDescription) used.push('job description');
      if (fitFocusInstructions.trim()) used.push('evaluation focus');
      setFitInputSummary('Inputs used: ' + used.join('; ') + '.');
    } catch {
      if (isMountedRef.current && token === fitRequestToken.current) {
        setFitError('AI fit assessment failed. Your saved resume and job data were not modified.');
      }
    } finally {
      if (isMountedRef.current && token === fitRequestToken.current) {
        isAssessingFitRef.current = false;
        setIsAssessingFit(false);
      }
    }
  }

  function cancelFitAssessment(): void {
    if (!isAssessingFit) return;
    fitRequestToken.current += 1;
    isAssessingFitRef.current = false;
    setIsAssessingFit(false);
    setFitError('Fit assessment was canceled. The request may already have reached the provider.');
    void resumeAi.cancel().catch(() => undefined);
  }

  function clearFitAssessment(): void {
    setFitAssessment(null); setFitInputSummary('');
    setFitError('');
  }

  function startCreating(): void {
    const initial = emptyCvDraft({
      title: application.position + ' — CV',
      targetRole: application.position,
      language: application.requiredLanguages[0] ?? 'English',
      content: baseCv?.content ?? '',
    });
    setFormValues(initial);
    setSavedSnapshot(emptyCvDraft({
      title: initial.title,
      targetRole: initial.targetRole,
      language: initial.language,
    }));
    setSaveError('');
    setNotice('');
    setIsEditing(true);
  }

  function startEditing(): void {
    if (!draft) return;
    const snapshot: CvDraftInput = {
      title: draft.title,
      targetRole: draft.targetRole,
      language: draft.language,
      content: draft.content,
      notes: draft.notes,
    };
    setFormValues(snapshot);
    setSavedSnapshot(snapshot);
    setSaveError('');
    setNotice('');
    setIsEditing(true);
  }

  function cancelEditing(): void {
    if (isBusyRef.current) return;
    setFormValues(savedSnapshot);
    setSaveError('');
    setIsEditing(false);
  }

  function copyFromBaseCv(): void {
    if (isBusyRef.current || !baseCv) return;
    setFormValues((previous) => ({ ...previous, content: baseCv.content }));
    setSaveError('');
  }

  async function save(): Promise<void> {
    if (isBusyRef.current) return;
    const parsed = cvDraftInput.safeParse(formValues);
    if (!parsed.success) {
      setSaveError(parsed.error.issues[0]?.message ?? 'Review CV draft fields.');
      return;
    }
    isBusyRef.current = true;
    setIsSaving(true);
    setSaveError('');
    setNotice('');
    try {
      const result = await client.saveDraft(application.id, parsed.data);
      if (!result.ok) {
        setSaveError(result.message);
        return;
      }
      const next: CvDraftInput = {
        title: result.data.title,
        targetRole: result.data.targetRole,
        language: result.data.language,
        content: result.data.content,
        notes: result.data.notes,
      };
      setDraft(result.data);
      setFormValues(next);
      setSavedSnapshot(next);
      setIsEditing(false);
      setNotice('CV draft saved.');
    } catch {
      setSaveError('Save failed. Your draft edits remain in the form.');
    } finally {
      isBusyRef.current = false;
      setIsSaving(false);
    }
  }

  async function saveContent(content: string): Promise<boolean> {
    if (isBusyRef.current) return false;
    const existing = draft;
    const fallbackTitle = (application.position.trim() || 'Tailored resume').slice(0, 200 - ' — Tailored resume'.length) + ' — Tailored resume';
    const parsed = cvDraftInput.safeParse({
      title: existing?.title ?? fallbackTitle,
      targetRole: existing?.targetRole ?? application.position,
      language: existing?.language ?? application.requiredLanguages[0] ?? 'English',
      content,
      notes: existing?.notes ?? '',
    });
    if (!parsed.success) {
      setSaveError(parsed.error.issues[0]?.message ?? 'Review the tailored resume text.');
      return false;
    }
    isBusyRef.current = true;
    setIsSaving(true);
    setSaveError('');
    setNotice('');
    try {
      const result = await client.saveDraft(application.id, parsed.data);
      if (!result.ok) {
        setSaveError(result.message);
        return false;
      }
      const next: CvDraftInput = {
        title: result.data.title,
        targetRole: result.data.targetRole,
        language: result.data.language,
        content: result.data.content,
        notes: result.data.notes,
      };
      setDraft(result.data);
      setFormValues(next);
      setSavedSnapshot(next);
      setIsEditing(false);
      setNotice('Tailored draft saved for this application.');
      return true;
    } catch {
      setSaveError('Save failed. Your tailored text remains in the editor.');
      return false;
    } finally {
      isBusyRef.current = false;
      setIsSaving(false);
    }
  }

  async function confirmDelete(): Promise<void> {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    setIsDeleting(true);
    setDeleteError('');
    try {
      const result = await client.removeDraft(application.id);
      if (!result.ok) {
        setDeleteError(result.message);
        return;
      }
      setDraft(null);
      setIsEditing(false);
      setIsDeleteDialogOpen(false);
      setNotice('CV draft deleted.');
    } catch {
      setDeleteError('Deletion failed. The CV draft remains saved.');
    } finally {
      isBusyRef.current = false;
      setIsDeleting(false);
    }
  }

  return {
    selectedMaster,
    masterOptions,
    isSelectingMaster,
    isLoadingMaster,
    reloadMasterSelection,
    isMasterUnconfirmed,
    selectionError,
    masterOptionsError,
    selectMaster,
    draft,
    baseCv,
    fitAssessment,
    fitError,
    isAssessingFit,
    isFitConsentOpen,
    fitConsentOptions,
    fitConsentPreview,
    fitInputText,
    fitFocusInstructions,
    fitInputSummary,
    setFitInputText,
    setFitFocusInstructions,
    aiConnected,
    isEditing,
    formValues,
    isLoading,
    isSaving,
    isDeleting,
    isDeleteDialogOpen,
    loadError,
    saveError,
    deleteError,
    notice,
    load,
    openFitConsent,
    closeFitConsent,
    setFitConsentOption: (field, checked) => {
      setFitConsentOptions((previous) => ({ ...previous, [field]: checked }));
      setFitError('');
    },
    executeFitAssessment,
    cancelFitAssessment,
    clearFitAssessment,
    startCreating,
    startEditing,
    cancelEditing,
    copyFromBaseCv,
    changeField: (field, value) => {
      setFormValues((previous) => ({ ...previous, [field]: value }));
      setSaveError('');
    },
    save,
    saveContent,
    requestDelete: () => {
      setDeleteError('');
      setIsDeleteDialogOpen(true);
    },
    confirmDelete,
    cancelDelete: () => {
      if (!isBusyRef.current) setIsDeleteDialogOpen(false);
    },
    dismissNotice: () => setNotice(''),
  };
}

