import { useCallback, useEffect, useRef, useState } from 'react';
import type { Application } from '../../../../shared/contracts/application';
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
import { assessCvFit, type CvFitAssessment } from '../models/cvFitAssessment';
import { cvClient } from '../cvClient';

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
  fitAssessment: CvFitAssessment | null;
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
  runFitAssessment: () => void;
  clearFitAssessment: () => void;
  startCreating: () => void;
  startEditing: () => void;
  cancelEditing: () => void;
  copyFromBaseCv: () => void;
  changeField: <K extends keyof CvDraftInput>(field: K, value: CvDraftInput[K]) => void;
  save: () => Promise<void>;
  requestDelete: () => void;
  confirmDelete: () => Promise<void>;
  cancelDelete: () => void;
  dismissNotice: () => void;
}

export function useCvDraftPresenter(
  application: Application,
  onGuardChange?: (guard: ActivityGuard) => void,
  client: CvApi = cvClient,
  library: ResumeLibraryApi = resumeLibraryClient,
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
  const [fitAssessment, setFitAssessment] = useState<CvFitAssessment | null>(null);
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
  const isBusy = isSaving || isDeleting || isSelectingMaster || isLoading || isLoadingMaster;
  const isDirty = isMasterUnconfirmed || (isEditing && JSON.stringify(formValues) !== JSON.stringify(savedSnapshot));

  useEffect(() => {
    onGuardChange?.({ isBusy, isDirty });
  }, [isBusy, isDirty, onGuardChange]);

  useEffect(() => () => {
    onGuardChange?.({ isBusy: false, isDirty: false });
  }, [onGuardChange]);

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
        setFitAssessment(null);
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
    if (isBusyRef.current || isLoading || isLoadingMaster || isEditing || isMasterUnconfirmed || selectionError) return;
    isBusyRef.current = true;
    setIsSelectingMaster(true);
    setSelectionError('');
    setIsMasterUnconfirmed(true);
    setFitAssessment(null);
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

  function runFitAssessment(): void {
    if (isMasterUnconfirmed || isSelectingMaster || isLoadingMaster || selectionError || !baseCv || !baseCv.content.trim()) return;
    setFitAssessment(assessCvFit(baseCv, application));
  }

  function clearFitAssessment(): void {
    setFitAssessment(null);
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
    runFitAssessment,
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

