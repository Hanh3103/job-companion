import { useCallback, useEffect, useRef, useState } from 'react';
import {
  resumeProgressInput,
  type ResumeProgress,
  type ResumeProgressApi,
  type ResumeStep,
} from '../../../../shared/contracts/resumeProgress';

const client: ResumeProgressApi = {
  get: (id) => window.resumeProgress.get(id),
  save: (id, input) => window.resumeProgress.save(id, input),
};

export function isResumeProgressDirty(
  values: ResumeProgress,
  saved: ResumeProgress,
  hasUnconfirmedWrite: boolean,
): boolean {
  return hasUnconfirmedWrite || JSON.stringify(values) !== JSON.stringify(saved);
}

export interface ResumeProgressPresenter {
  values: ResumeProgress;
  isLoading: boolean;
  isSaving: boolean;
  loadError: string;
  saveError: string;
  isDirty: boolean;
  load: () => Promise<void>;
  change: (step: ResumeStep, value: string) => void;
  retry: () => void;
  discard: () => void;
}

export function useResumeProgressPresenter(
  applicationId: string,
  api: ResumeProgressApi = client,
): ResumeProgressPresenter {
  const [values, setValues] = useState<ResumeProgress>({});
  const [saved, setSaved] = useState<ResumeProgress>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [hasUnconfirmedWrite, setHasUnconfirmedWrite] = useState(false);
  const isRequestInFlight = useRef(false);
  const isActive = useRef(true);

  useEffect(() => {
    isActive.current = true;
    return () => {
      isActive.current = false;
    };
  }, []);

  const load = useCallback(async (): Promise<void> => {
    if (isRequestInFlight.current) return;

    isRequestInFlight.current = true;
    setIsLoading(true);
    setLoadError('');
    setSaveError('');

    try {
      const result = await api.get(applicationId);
      if (!isActive.current) return;

      if (!result.ok) {
        setLoadError(result.message);
        return;
      }

      const parsed = resumeProgressInput.parse(result.data);
      setValues(parsed);
      setSaved(parsed);
      setHasUnconfirmedWrite(false);
    } catch {
      if (isActive.current) {
        setLoadError('Cannot load tracking statuses. Retry before editing them.');
      }
    } finally {
      isRequestInFlight.current = false;
      if (isActive.current) setIsLoading(false);
    }
  }, [api, applicationId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function persist(next: ResumeProgress): Promise<void> {
    if (isRequestInFlight.current || isLoading || loadError) return;

    isRequestInFlight.current = true;
    setIsSaving(true);
    setSaveError('');
    setHasUnconfirmedWrite(true);

    try {
      const result = await api.save(applicationId, next);
      if (!isActive.current) return;

      if (!result.ok) {
        setSaveError(result.message);
        return;
      }

      const parsed = resumeProgressInput.parse(result.data);
      setValues(parsed);
      setSaved(parsed);
      setHasUnconfirmedWrite(false);
    } catch {
      if (isActive.current) {
        setSaveError(
          'Could not confirm the status save. Your selection is retained; retry or reload saved values.',
        );
      }
    } finally {
      isRequestInFlight.current = false;
      if (isActive.current) setIsSaving(false);
    }
  }

  return {
    values,
    isLoading,
    isSaving,
    loadError,
    saveError,
    isDirty: isResumeProgressDirty(values, saved, hasUnconfirmedWrite),
    load,
    change: (step: ResumeStep, value: string): void => {
      if (isRequestInFlight.current || isLoading || loadError) return;

      const parsed = resumeProgressInput.safeParse({
        ...values,
        [step]: value === '__workflow' ? null : value,
      });

      if (!parsed.success) return;

      setValues(parsed.data);
      void persist(parsed.data);
    },
    retry: (): void => {
      void persist(values);
    },
    discard: (): void => {
      if (!isRequestInFlight.current) void load();
    },
  };
}
