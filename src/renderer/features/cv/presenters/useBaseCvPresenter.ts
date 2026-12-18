import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  baseCvInput,
  emptyBaseCv,
  type BaseCvInput,
  type CvApi,
} from '../../../../shared/contracts/cv';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { cvClient } from '../cvClient';

export interface BaseCvPresenter {
  formValues: BaseCvInput;
  isLoading: boolean;
  isSaving: boolean;
  isDirty: boolean;
  loadError: string;
  saveError: string;
  notice: string;
  load: () => Promise<void>;
  changeContent: (value: string) => void;
  changeNotes: (value: string) => void;
  save: () => Promise<void>;
  discard: () => void;
  dismissNotice: () => void;
}

export function useBaseCvPresenter(
  onGuardChange: (guard: ActivityGuard) => void,
  client: CvApi = cvClient,
): BaseCvPresenter {
  const [formValues, setFormValues] = useState<BaseCvInput>(emptyBaseCv);
  const [savedValues, setSavedValues] = useState<BaseCvInput>(emptyBaseCv);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const isRequestInFlight = useRef(false);
  const isLoadInFlight = useRef(false);
  const isDirty = JSON.stringify(formValues) !== JSON.stringify(savedValues);

  useLayoutEffect(() => {
    onGuardChange({ isBusy: isSaving, isDirty });
  }, [isDirty, isSaving, onGuardChange]);

  useLayoutEffect(() => () => {
    onGuardChange({ isBusy: false, isDirty: false });
  }, [onGuardChange]);

  const load = useCallback(async (): Promise<void> => {
    if (isLoadInFlight.current || isRequestInFlight.current) return;
    isLoadInFlight.current = true;
    setIsLoading(true);
    setLoadError('');

    try {
      const result = await client.getBaseCv();
      if (!result.ok) {
        setLoadError(result.message);
        return;
      }

      const values = result.data
        ? baseCvInput.parse({
          content: result.data.content,
          notes: result.data.notes,
        })
        : emptyBaseCv();
      setFormValues(values);
      setSavedValues(values);
      setSaveError('');
    } catch {
      setLoadError('Cannot load resume. Retry to reconnect to local storage.');
    } finally {
      isLoadInFlight.current = false;
      setIsLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(): Promise<void> {
    if (isRequestInFlight.current || isLoadInFlight.current) return;
    const validation = baseCvInput.safeParse(formValues);
    if (!validation.success) {
      setSaveError(validation.error.issues[0]?.message ?? 'Review resume fields.');
      return;
    }

    isRequestInFlight.current = true;
    setIsSaving(true);
    setSaveError('');
    setNotice('');
    try {
      const result = await client.saveBaseCv(validation.data);
      if (!result.ok) {
        setSaveError(result.message);
        return;
      }
      const savedValues = baseCvInput.parse({
        content: result.data.content,
        notes: result.data.notes,
      });
      setFormValues(savedValues);
      setSavedValues(savedValues);
      setNotice('Resume saved locally.');
    } catch {
      setSaveError('Could not save resume. Your edits are retained; retry saving.');
    } finally {
      isRequestInFlight.current = false;
      setIsSaving(false);
    }
  }

  function discard(): void {
    if (isRequestInFlight.current) return;
    setFormValues(savedValues);
    setSaveError('');
  }

  return {
    formValues,
    isLoading,
    isSaving,
    isDirty,
    loadError,
    saveError,
    notice,
    load,
    changeContent: (content) => {
      setFormValues((previous) => ({ ...previous, content }));
      setSaveError('');
    },
    changeNotes: (notes) => {
      setFormValues((previous) => ({ ...previous, notes }));
      setSaveError('');
    },
    save,
    discard,
    dismissNotice: () => setNotice(''),
  };
}