import { useCallback, useEffect, useRef, useState } from 'react';
import type { Application } from '../../../../shared/contracts/application';
import {
  cvDraftInput,
  emptyCvDraft,
  type BaseCv,
  type CvApi,
  type CvDraft,
  type CvDraftInput,
} from '../../../../shared/contracts/cv';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { assessCvFit, type CvFitAssessment } from '../models/cvFitAssessment';
import { cvClient } from '../cvClient';

export interface CvDraftPresenter {
  draft: CvDraft | null;
  baseCv: BaseCv | null;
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
): CvDraftPresenter {
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [baseCv, setBaseCv] = useState<BaseCv | null>(null);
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
  const isBusy = isSaving || isDeleting;
  const isDirty = isEditing && JSON.stringify(formValues) !== JSON.stringify(savedSnapshot);

  useEffect(() => {
    onGuardChange?.({ isBusy, isDirty });
  }, [isBusy, isDirty, onGuardChange]);

  useEffect(() => () => {
    onGuardChange?.({ isBusy: false, isDirty: false });
  }, [onGuardChange]);

  const load = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError('');
    try {
      const [draftResult, baseResult] = await Promise.all([
        client.getDraft(application.id),
        client.getBaseCv(),
      ]);
      if (!draftResult.ok) {
        setLoadError(draftResult.message);
        return;
      }
      if (!baseResult.ok) {
        setLoadError(baseResult.message);
        return;
      }
      setDraft(draftResult.data);
      setBaseCv(baseResult.data);
      setFitAssessment(null);
      setIsEditing(false);
      if (draftResult.data) {
        const snapshot: CvDraftInput = {
          title: draftResult.data.title,
          targetRole: draftResult.data.targetRole,
          language: draftResult.data.language,
          content: draftResult.data.content,
          notes: draftResult.data.notes,
        };
        setFormValues(snapshot);
        setSavedSnapshot(snapshot);
      }
    } catch {
      setLoadError('Cannot load CV draft. Retry to reconnect to local storage.');
    } finally {
      setIsLoading(false);
    }
  }, [application.id, client]);

  useEffect(() => {
    void load();
  }, [load]);

  function runFitAssessment(): void {
    if (!baseCv || !baseCv.content.trim()) return;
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

