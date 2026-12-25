import { useEffect, useRef, useState } from 'react';
import type { DuplicateCleanupResult, ResumeDuplicatesApi } from '../../../../shared/contracts/resumeDuplicates';
import { resumeDuplicatesClient } from '../resumeDuplicatesClient';
import {
  buildDuplicateCleanupRequest,
  createDuplicateGroupReviews,
  duplicateSelectionIsReady,
  type DuplicateGroupReview,
} from '../models/resumeDuplicatesPresentation';

export type DuplicateDialogStep = 'results' | 'retained' | 'confirm';

export interface ResumeDuplicatesPresenterOptions {
  onDeleted?: (result: DuplicateCleanupResult) => void;
  onRefreshLibrary: () => Promise<void> | void;
}

export function useResumeDuplicatesPresenter(
  options: ResumeDuplicatesPresenterOptions,
  client: ResumeDuplicatesApi = resumeDuplicatesClient,
) {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<DuplicateDialogStep>('results');
  const [isLoading, setIsLoading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasResult, setHasResult] = useState(false);
  const [groups, setGroups] = useState<DuplicateGroupReview[]>([]);
  const [error, setError] = useState('');
  const alive = useRef(true);
  const locked = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function refreshAfterFailure(): Promise<void> {
    let refreshNotice = '';
    try {
      await options.onRefreshLibrary();
    } catch {
      refreshNotice = ' The library could not be refreshed; refresh it after closing this dialog.';
    }
    try {
      const result = await client.scan();
      if (!alive.current) return;
      if (!result.ok) {
        setHasResult(false);
        setStep('results');
        setError(previous => previous + ' Refresh duplicate detection failed. Close and run Detect duplicates again.' + refreshNotice);
        return;
      }
      setGroups(createDuplicateGroupReviews(result.data));
      setStep('results');
      setHasResult(true);
      if (refreshNotice) setError(previous => previous + refreshNotice);
    } catch {
      if (!alive.current) return;
      setHasResult(false);
      setStep('results');
      setError(previous => previous + ' Refresh duplicate detection failed. Close and run Detect duplicates again.' + refreshNotice);
    }
  }

  async function performScan(): Promise<void> {
    if (locked.current) return;
    locked.current = true;
    setIsLoading(true);
    setError('');
    try {
      const result = await client.scan();
      if (!alive.current) return;
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setGroups(createDuplicateGroupReviews(result.data));
      setHasResult(true);
    } catch {
      if (alive.current) setError('Cannot detect duplicates. Your saved resumes were not changed. Retry detection.');
    } finally {
      locked.current = false;
      if (alive.current) setIsLoading(false);
    }
  }

  async function open(): Promise<void> {
    if (locked.current) return;
    setIsOpen(true);
    setStep('results');
    setGroups([]);
    setHasResult(false);
    setError('');
    setIsLoading(false);
    setIsDeleting(false);
    await performScan();
  }

  function cancel(): void {
    if (locked.current) return;
    setIsOpen(false);
    setStep('results');
    setGroups([]);
    setHasResult(false);
    setError('');
    setIsLoading(false);
    setIsDeleting(false);
  }

  function toggleGroup(key: string, confirmed: boolean): void {
    if (locked.current) return;
    setGroups(previous => previous.map(group => {
      if (group.key !== key) return group;
      return {
        ...group,
        confirmed,
        retainedId: confirmed ? group.retainedId : null,
      };
    }));
    setError('');
  }

  function setRetained(key: string, masterId: string): void {
    if (locked.current) return;
    setGroups(previous => previous.map(group => {
      if (group.key !== key || !group.masters.some(master => master.id === masterId)) return group;
      return { ...group, retainedId: masterId };
    }));
    setError('');
  }

  function confirmGroups(): void {
    if (locked.current) return;
    if (!groups.some(group => group.confirmed)) {
      setError('Select at least one duplicate group to confirm.');
      return;
    }
    setError('');
    setStep('retained');
  }

  function backToResults(): void {
    if (locked.current) return;
    setError('');
    setStep('results');
  }

  function reviewDeletion(): void {
    if (locked.current) return;
    if (!duplicateSelectionIsReady(groups)) {
      setError('Choose one retained master for each confirmed group and resolve any used non-retained masters.');
      return;
    }
    setError('');
    setStep('confirm');
  }

  function backToRetained(): void {
    if (locked.current) return;
    setError('');
    setStep('retained');
  }

  async function deleteDuplicates(): Promise<void> {
    if (locked.current) return;
    const request = buildDuplicateCleanupRequest(groups);
    if (!request) {
      setError('Choose one retained master for each confirmed group and resolve any used non-retained masters.');
      return;
    }
    locked.current = true;
    setIsDeleting(true);
    setError('');
    let completed: DuplicateCleanupResult | null = null;
    try {
      const result = await client.deleteUnused(request);
      if (!alive.current) return;
      if (!result.ok) {
        setError(result.message);
        await refreshAfterFailure();
        return;
      }
      completed = result.data;
    } catch {
      if (!alive.current) return;
      setError('The duplicate cleanup result could not be confirmed. Reviewing the refreshed library and duplicate groups before retrying.');
      await refreshAfterFailure();
      return;
    } finally {
      locked.current = false;
      if (alive.current) setIsDeleting(false);
    }
    if (!alive.current || !completed) return;
    setIsOpen(false);
    setStep('results');
    setGroups([]);
    setHasResult(false);
    setError('');
    options.onDeleted?.(completed);
    try {
      await options.onRefreshLibrary();
    } catch {
      // The deletion is already committed; keep that result and let the library presenter report refresh failure.
    }
  }

  return {
    isOpen,
    step,
    isLoading,
    isDeleting,
    isBusy: isLoading || isDeleting,
    hasResult,
    groups,
    error,
    open,
    retryScan: performScan,
    cancel,
    toggleGroup,
    setRetained,
    confirmGroups,
    backToResults,
    reviewDeletion,
    backToRetained,
    deleteDuplicates,
  };
}

export type ResumeDuplicatesPresenter = ReturnType<typeof useResumeDuplicatesPresenter>;
