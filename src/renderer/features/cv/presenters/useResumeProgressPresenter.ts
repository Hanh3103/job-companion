import { useCallback, useEffect, useRef, useState } from 'react';
import { resumeProgressInput, type ResumeProgress, type ResumeProgressApi, type ResumeStep } from '../../../../shared/contracts/resumeProgress';
const client: ResumeProgressApi = {
  get: id => window.resumeProgress.get(id),
  save: (id, input) => window.resumeProgress.save(id, input),
};
export function isResumeProgressDirty(values: ResumeProgress, saved: ResumeProgress, hasUnconfirmedWrite: boolean): boolean {
  return hasUnconfirmedWrite || JSON.stringify(values) !== JSON.stringify(saved);
}
/** Preserve unrelated local status edits when confirming only the fit status. */
export function mergeFitStatusResult(local: ResumeProgress, previous: ResumeProgress, server: ResumeProgress, pendingSteps: readonly ResumeStep[] = []): ResumeProgress {
  const merged = { ...server };
  for (const step of ['master', 'tailored', 'apply'] as const) {
    if ((pendingSteps.includes(step) || local[step] !== previous[step])
      && (local[step] ?? null) !== (server[step] ?? null)) Object.assign(merged, { [step]: local[step] });
  }
  return resumeProgressInput.parse(merged);
}
export function useResumeProgressPresenter(applicationId: string, api: ResumeProgressApi = client) {
  const [values, setValues] = useState<ResumeProgress>({});
  const [saved, setSaved] = useState<ResumeProgress>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [hasUnconfirmedWrite, setHasUnconfirmedWrite] = useState(false);
  const request = useRef(false);
  const pendingSteps = useRef(new Set<ResumeStep>());
  const retryFitOnly = useRef(false);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const load = useCallback(async () => {
    if (request.current) return;
    request.current = true; setIsLoading(true); setLoadError(''); setSaveError('');
    try {
      const result = await api.get(applicationId);
      if (!active.current) return;
      if (!result.ok) { setLoadError(result.message); return; }
      const parsed = resumeProgressInput.parse(result.data);
      setValues(parsed); setSaved(parsed); setHasUnconfirmedWrite(false);
      pendingSteps.current.clear(); retryFitOnly.current = false;
    } catch { if (active.current) setLoadError('Cannot load tracking statuses. Retry before editing them.'); }
    finally { request.current = false; if (active.current) setIsLoading(false); }
  }, [api, applicationId]);
  useEffect(() => { void load(); }, [load]);
  async function persist(next: ResumeProgress, fitOnly = false): Promise<void> {
    if (request.current || isLoading || loadError) return;
    request.current = true; setIsSaving(true); setSaveError(''); setHasUnconfirmedWrite(true);
    try {
      const result = await api.save(applicationId, fitOnly ? { fit: 'Assessed' } : next);
      if (!active.current) return;
      if (!result.ok) { setSaveError(result.message); return; }
      const parsed = resumeProgressInput.parse(result.data);
      if (fitOnly && parsed.fit !== 'Assessed') throw new Error('Fit status was not confirmed.');
      const merged = fitOnly ? mergeFitStatusResult(next, saved, parsed, [...pendingSteps.current]) : parsed;
      for (const step of [...pendingSteps.current]) {
        if (!fitOnly || step === 'fit' || (merged[step] ?? null) === (parsed[step] ?? null)) pendingSteps.current.delete(step);
      }
      retryFitOnly.current = false;
      setValues(merged); setSaved(parsed); setHasUnconfirmedWrite(false);
      if (isResumeProgressDirty(merged, parsed, false)) setSaveError('Other tracking changes remain unsaved. Retry or reload saved values.');
    } catch { if (active.current) setSaveError('Could not confirm the status save. Your selection is retained; retry or reload saved values.'); }
    finally { request.current = false; if (active.current) setIsSaving(false); }
  }
  return {
    values, isLoading, isSaving, loadError, saveError,
    isDirty: isResumeProgressDirty(values, saved, hasUnconfirmedWrite),
    load,
    change: (step: ResumeStep, value: string) => {
      if (request.current || isLoading || loadError) return;
      const parsed = resumeProgressInput.safeParse({ ...values, [step]: value === '__workflow' ? null : value });
      if (!parsed.success) return;
      pendingSteps.current.add(step); retryFitOnly.current = false;
      setValues(parsed.data);
      void persist(parsed.data);
    },
    markFitAssessed: () => {
      if (request.current || isLoading || loadError) return false;
      const next: ResumeProgress = { ...values, fit: 'Assessed' };
      pendingSteps.current.add('fit'); retryFitOnly.current = true;
      setValues(next);
      void persist(next, true);
      return true;
    },
    retry: () => { void persist(values, retryFitOnly.current); },
    discard: () => { if (!request.current) void load(); },
  };
}
