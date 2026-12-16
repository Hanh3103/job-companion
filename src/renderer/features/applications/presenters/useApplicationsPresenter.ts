import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applicationInput,
  emptyApplication,
  getApplicationInput,
  type Application,
  type ApplicationApi,
  type ApplicationInput,
  type StatusFilter,
} from '../../../../shared/contracts/application';
import { applicationClient } from '../applicationClient';

export type ChangeApplicationField = <TField extends keyof ApplicationInput>(
  field: TField,
  value: ApplicationInput[TField],
) => void;

export interface ApplicationsPresenter {
  applications: Application[];
  visibleApplications: Application[];
  statusFilter: StatusFilter;
  selectedApplication: Application | null;
  formValues: ApplicationInput;
  fieldErrors: Record<string, string>;
  isFormOpen: boolean;
  isLoading: boolean;
  isSaving: boolean;
  isDeleting: boolean;
  listError: string;
  saveError: string;
  deleteError: string;
  notice: string;
  isDiscardDialogOpen: boolean;
  isDeleteDialogOpen: boolean;
  loadApplications: () => Promise<void>;
  changeStatusFilter: (filter: StatusFilter) => void;
  addApplication: () => void;
  selectApplication: (application: Application) => void;
  changeField: ChangeApplicationField;
  saveApplication: () => Promise<void>;
  cancelEditing: () => void;
  requestDelete: () => void;
  confirmDelete: () => Promise<void>;
  cancelDelete: () => void;
  keepEditing: () => void;
  discardChanges: () => void;
  dismissNotice: () => void;
}

export function useApplicationsPresenter(
  client: ApplicationApi = applicationClient,
): ApplicationsPresenter {
  const [applications, setApplications] = useState<Application[]>([]);
  const [selectedApplication, setSelectedApplication] = useState<Application | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [formValues, setFormValues] = useState<ApplicationInput>(emptyApplication);
  const [savedFormValues, setSavedFormValues] = useState<ApplicationInput>(emptyApplication);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ execute: () => void } | null>(null);
  const [listError, setListError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [notice, setNotice] = useState('');
  const isRequestInFlight = useRef(false);
  const hasUnsavedChanges = isFormOpen
    && JSON.stringify(formValues) !== JSON.stringify(savedFormValues);
  const isBusy = isSaving || isDeleting;

  const loadApplications = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setListError('');

    try {
      const result = await client.list('All');
      if (!result.ok) {
        setListError(result.message);
        return;
      }
      setApplications(result.data);
    } catch {
      setListError('Cannot load applications. Retry to reconnect to local storage.');
    } finally {
      setIsLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);
  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent): void {
      if (hasUnsavedChanges || isBusy) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, isBusy]);

  const visibleApplications = useMemo(() => applications
    .filter((application) => statusFilter === 'All' || application.status === statusFilter)
    .sort((first, second) => {
      const dateOrder = (first.deadline || '9999-99-99')
        .localeCompare(second.deadline || '9999-99-99');
      return dateOrder || first.id.localeCompare(second.id);
    }), [applications, statusFilter]);

  function guardUnsavedChanges(action: () => void): void {
    if (isRequestInFlight.current) return;
    if (hasUnsavedChanges) {
      setPendingAction({ execute: action });
      return;
    }
    action();
  }

  function openForm(application: Application | null): void {
    const input = application ? getApplicationInput(application) : emptyApplication();
    setSelectedApplication(application);
    setFormValues(input);
    setSavedFormValues(input);
    setFieldErrors({});
    setSaveError('');
    setNotice('');
    setIsFormOpen(true);
  }

  function changeField<TField extends keyof ApplicationInput>(
    field: TField,
    value: ApplicationInput[TField],
  ): void {
    if (isRequestInFlight.current) return;
    setFormValues((previous) => ({ ...previous, [field]: value }));
    setSaveError('');
  }

  async function saveApplication(): Promise<void> {
    if (isRequestInFlight.current) return;
    const validation = applicationInput.safeParse(formValues);

    if (!validation.success) {
      const errors: Record<string, string> = {};
      for (const issue of validation.error.issues) {
        errors[String(issue.path[0])] = issue.message;
      }
      setFieldErrors(errors);
      setSaveError('Review the highlighted fields. Your input is retained.');
      return;
    }

    isRequestInFlight.current = true;
    setIsSaving(true);
    setFieldErrors({});
    setSaveError('');

    try {
      const result = selectedApplication
        ? await client.update(selectedApplication.id, validation.data)
        : await client.create(validation.data);

      if (!result.ok) {
        setSaveError(result.message);
        return;
      }

      setApplications((previous) => [
        ...previous.filter((application) => application.id !== result.data.id),
        result.data,
      ]);
      setSelectedApplication(result.data);
      setFormValues(validation.data);
      setSavedFormValues(validation.data);
      setIsFormOpen(false);
      setNotice('Application saved locally.');
    } catch {
      setSaveError('Could not save. Your input is retained; retry saving.');
    } finally {
      isRequestInFlight.current = false;
      setIsSaving(false);
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!selectedApplication || isRequestInFlight.current) return;
    isRequestInFlight.current = true;
    setIsDeleting(true);
    setDeleteError('');

    try {
      const result = await client.remove(selectedApplication.id);
      if (!result.ok) {
        setDeleteError(result.message);
        return;
      }
      setApplications((previous) => previous.filter(
        (application) => application.id !== selectedApplication.id,
      ));
      setIsDeleteDialogOpen(false);
      setIsFormOpen(false);
      setSelectedApplication(null);
      setSavedFormValues(formValues);
      setNotice('Application deleted.');
    } catch {
      setDeleteError('Deletion failed. The record remains visible. Retry or cancel.');
    } finally {
      isRequestInFlight.current = false;
      setIsDeleting(false);
    }
  }

  function discardChanges(): void {
    const action = pendingAction;
    setPendingAction(null);
    setFormValues(savedFormValues);
    setFieldErrors({});
    setSaveError('');
    action?.execute();
  }

  return {
    applications, visibleApplications, statusFilter, selectedApplication,
    formValues, fieldErrors, isFormOpen, isLoading, isSaving, isDeleting,
    listError, saveError, deleteError, notice,
    isDiscardDialogOpen: pendingAction !== null,
    isDeleteDialogOpen,
    loadApplications,
    changeStatusFilter: (filter) => guardUnsavedChanges(() => setStatusFilter(filter)),
    addApplication: () => guardUnsavedChanges(() => openForm(null)),
    selectApplication: (application) => guardUnsavedChanges(() => openForm(application)),
    changeField,
    saveApplication,
    cancelEditing: () => guardUnsavedChanges(() => {
      setIsFormOpen(false);
      setNotice('');
    }),
    requestDelete: () => {
      if (isRequestInFlight.current) return;
      setDeleteError('');
      setIsDeleteDialogOpen(true);
    },
    confirmDelete,
    cancelDelete: () => {
      if (!isRequestInFlight.current) setIsDeleteDialogOpen(false);
    },
    keepEditing: () => setPendingAction(null),
    discardChanges,
    dismissNotice: () => setNotice(''),
  };
}
