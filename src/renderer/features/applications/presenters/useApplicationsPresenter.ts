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
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { updateApplicationStatus } from '../applicationActions';
import {
  buildPipelineColumns,
  selectApplications,
  type ApplicationScreen,
  type ApplicationStatus,
  type PipelineColumn,
  type PipelineView,
} from '../models/applicationPipeline';

export type ChangeApplicationField = <TField extends keyof ApplicationInput>(
  field: TField,
  value: ApplicationInput[TField],
) => void;

export interface ApplicationsPresenter {
  activityGuard: ActivityGuard;
  setActivityGuard: (guard: ActivityGuard) => void;
  openDashboard: () => void;
  openPipeline: (filter: StatusFilter) => void;
  applications: Application[];
  visibleApplications: Application[];
  pipelineColumns: PipelineColumn[];
  pipelineView: PipelineView;
  screen: ApplicationScreen;
  statusFilter: StatusFilter;
  selectedApplication: Application | null;
  formValues: ApplicationInput;
  fieldErrors: Record<string, string>;
  isLoading: boolean;
  isSaving: boolean;
  isDeleting: boolean;
  isChangingStatus: boolean;
  updatingApplicationId: string | null;
  listError: string;
  saveError: string;
  deleteError: string;
  statusError: string;
  notice: string;
  isDiscardDialogOpen: boolean;
  isDeleteDialogOpen: boolean;
  loadApplications: () => Promise<void>;
  changeStatusFilter: (filter: StatusFilter) => void;
  changePipelineView: (view: PipelineView) => void;
  returnToPipeline: () => void;
  addApplication: () => void;
  selectApplication: (application: Application) => void;
  editApplication: () => void;
  changeField: ChangeApplicationField;
  saveApplication: () => Promise<void>;
  changeApplicationStatus: (id: string, status: ApplicationStatus) => Promise<void>;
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
  const [screen, setScreen] = useState<ApplicationScreen>('dashboard');
  const [pipelineView, setPipelineView] = useState<PipelineView>('board');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [formValues, setFormValues] = useState<ApplicationInput>(emptyApplication);
  const [savedFormValues, setSavedFormValues] = useState<ApplicationInput>(emptyApplication);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [updatingApplicationId, setUpdatingApplicationId] = useState<string | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ execute: () => void } | null>(null);
  const [listError, setListError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [notice, setNotice] = useState('');
  const [activityGuard, setActivityGuardState] = useState<ActivityGuard>({ isBusy: false, isDirty: false });
  const childGuard = useRef<ActivityGuard>({ isBusy: false, isDirty: false });
  const setActivityGuard = useCallback((guard: ActivityGuard): void => {
    childGuard.current = guard;
    setActivityGuardState(guard);
  }, []);
  const isRequestInFlight = useRef(false);
  const isLoadInFlight = useRef(false);
  const hasUnsavedChanges = screen === 'form'
    && JSON.stringify(formValues) !== JSON.stringify(savedFormValues);
  const isChangingStatus = updatingApplicationId !== null;
  const isBusy = isSaving || isDeleting || isChangingStatus || activityGuard.isBusy;

  const loadApplications = useCallback(async (): Promise<void> => {
    if (isLoadInFlight.current || isRequestInFlight.current) return;
    isLoadInFlight.current = true;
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
      isLoadInFlight.current = false;
      setIsLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  useEffect(() => {
    function handleBeforeUnload(event: BeforeUnloadEvent): void {
      if (hasUnsavedChanges || childGuard.current.isDirty || childGuard.current.isBusy
        || isRequestInFlight.current || isBusy) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges, isBusy]);

  const visibleApplications = useMemo(
    () => selectApplications(applications, statusFilter),
    [applications, statusFilter],
  );
  const pipelineColumns = useMemo(
    () => buildPipelineColumns(applications, statusFilter),
    [applications, statusFilter],
  );

  function guardUnsavedChanges(action: () => void): void {
    if (isRequestInFlight.current || isLoadInFlight.current || childGuard.current.isBusy) return;
    if (hasUnsavedChanges || childGuard.current.isDirty) {
      setPendingAction({ execute: action });
      return;
    }
    action();
  }

  function replaceSavedApplication(application: Application): void {
    setApplications((previous) => [
      ...previous.filter((existing) => existing.id !== application.id),
      application,
    ]);
  }

  function openForm(application: Application | null): void {
    const input = application ? getApplicationInput(application) : emptyApplication();
    setSelectedApplication(application);
    setFormValues(input);
    setSavedFormValues(input);
    setFieldErrors({});
    setSaveError('');
    setStatusError('');
    setNotice('');
    setScreen('form');
  }

  function openDetails(application: Application): void {
    setSelectedApplication(application);
    setSaveError('');
    setStatusError('');
    setNotice('');
    setScreen('details');
  }

  function changeField<TField extends keyof ApplicationInput>(
    field: TField,
    value: ApplicationInput[TField],
  ): void {
    if (isRequestInFlight.current || screen !== 'form') return;
    setFormValues((previous) => ({ ...previous, [field]: value }));
    setSaveError('');
  }

  async function saveApplication(): Promise<void> {
    if (isRequestInFlight.current || childGuard.current.isBusy || screen !== 'form') return;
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

      replaceSavedApplication(result.data);
      setSelectedApplication(result.data);
      const savedInput = getApplicationInput(result.data);
      setFormValues(savedInput);
      setSavedFormValues(savedInput);
      setScreen('details');
      setNotice('Application saved locally.');
    } catch {
      setSaveError('Could not save. Your input is retained; retry saving.');
    } finally {
      isRequestInFlight.current = false;
      setIsSaving(false);
    }
  }

  async function changeApplicationStatus(id: string, status: ApplicationStatus): Promise<void> {
    if (isRequestInFlight.current || isLoadInFlight.current || childGuard.current.isBusy || screen !== 'pipeline') return;
    const application = applications.find((record) => record.id === id);
    if (!application || application.status === status) return;

    isRequestInFlight.current = true;
    setUpdatingApplicationId(id);
    setStatusError('');
    setNotice('');

    try {
      const result = await updateApplicationStatus(client, application, status);
      if (!result.ok) {
        setStatusError(result.message);
        return;
      }
      // Keep the saved stage visible until the main process confirms persistence.
      replaceSavedApplication(result.data);
      setSelectedApplication((previous) => previous?.id === id ? result.data : previous);
      setNotice('Status saved locally. The current filter may hide this application.');
    } catch {
      setStatusError('Could not change status. The saved status is unchanged. Select a status to retry.');
    } finally {
      isRequestInFlight.current = false;
      setUpdatingApplicationId(null);
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!selectedApplication || isRequestInFlight.current || childGuard.current.isBusy) return;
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
      setScreen('pipeline');
      setSelectedApplication(null);
      setFormValues(emptyApplication());
      setSavedFormValues(emptyApplication());
      setFieldErrors({});
      setNotice('Application deleted.');
    } catch {
      setDeleteError('Deletion failed. The record remains visible. Retry or cancel.');
    } finally {
      isRequestInFlight.current = false;
      setIsDeleting(false);
    }
  }

  function discardChanges(): void {
    if (isRequestInFlight.current) return;
    const action = pendingAction;
    setPendingAction(null);
    setFormValues(savedFormValues);
    setFieldErrors({});
    setSaveError('');
    action?.execute();
  }

  return {
    activityGuard,
    setActivityGuard,
    applications,
    visibleApplications,
    pipelineColumns,
    pipelineView,
    screen,
    statusFilter,
    selectedApplication,
    formValues,
    fieldErrors,
    isLoading,
    isSaving,
    isDeleting,
    isChangingStatus,
    updatingApplicationId,
    listError,
    saveError,
    deleteError,
    statusError,
    notice,
    isDiscardDialogOpen: pendingAction !== null,
    isDeleteDialogOpen,
    loadApplications,
    openDashboard: () => guardUnsavedChanges(() => {
      setScreen('dashboard');
      setStatusError('');
    }),
    openPipeline: (filter) => guardUnsavedChanges(() => {
      setStatusFilter(filter);
      setScreen('pipeline');
      setStatusError('');
    }),
    changeStatusFilter: (filter) => guardUnsavedChanges(() => setStatusFilter(filter)),
    changePipelineView: (view) => guardUnsavedChanges(() => setPipelineView(view)),
    returnToPipeline: () => guardUnsavedChanges(() => {
      setScreen('pipeline');
      setStatusError('');
    }),
    addApplication: () => guardUnsavedChanges(() => openForm(null)),
    selectApplication: (application) => guardUnsavedChanges(() => openDetails(application)),
    editApplication: () => {
      if (selectedApplication) guardUnsavedChanges(() => openForm(selectedApplication));
    },
    changeField,
    saveApplication,
    changeApplicationStatus,
    cancelEditing: () => guardUnsavedChanges(() => {
      setFormValues(savedFormValues);
      setFieldErrors({});
      setSaveError('');
      setScreen(selectedApplication ? 'details' : 'pipeline');
    }),
    requestDelete: () => {
      if (!selectedApplication || isRequestInFlight.current || childGuard.current.isBusy) return;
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
