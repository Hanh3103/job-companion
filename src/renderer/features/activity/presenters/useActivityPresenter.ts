import type { Result } from '../../../../shared/contracts/application';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  emptyEntry, emptyInterview, entryInput, interviewInput, interviewFields, hasInterviewScheduleChanged, getEntryInput, getInterviewInput,
  type ActivityApi, type ActivityBundle, type ApplicationEntry, type EntryInput,
  type Interview, type InterviewInput,
} from '../../../../shared/contracts/activity';
import { activityClient } from '../activityClient';

export interface ActivityGuard {
  isBusy: boolean;
  isDirty: boolean;
}

export type ActivityEditor =
  | { type: 'interview'; id: string | null; values: InterviewInput; baseline: InterviewInput }
  | { type: 'entry'; id: string | null; values: EntryInput; baseline: EntryInput };

export function useActivityPresenter(
  applicationId: string,
  onGuardChange: (guard: ActivityGuard) => void,
  client: ActivityApi = activityClient,
  onInterviewChange?: () => void,
) {
  const [bundle, setBundle] = useState<ActivityBundle | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [editor, setEditor] = useState<ActivityEditor | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<ApplicationEntry | null>(null);
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  const request = useRef(false);
  const loading = useRef(false);
  const isDirty = editor !== null && JSON.stringify(editor.values) !== JSON.stringify(editor.baseline);

  useLayoutEffect(() => {
    onGuardChange({ isBusy, isDirty });
  }, [isBusy, isDirty, onGuardChange]);
  useLayoutEffect(() => () => onGuardChange({ isBusy: false, isDirty: false }), [onGuardChange]);

  const load = useCallback(async (): Promise<void> => {
    if (loading.current) return;
    loading.current = true;
    setIsLoading(true);
    setLoadError('');
    try {
      const result = await client.forApplication(applicationId);
      if (result.ok) setBundle(result.data);
      else setLoadError(result.message);
    } catch {
      setLoadError('Could not refresh activity. Saved changes are not undone; retry loading.');
    } finally {
      loading.current = false;
      setIsLoading(false);
    }
  }, [applicationId, client]);

  useEffect(() => { void load(); }, [load]);

  function openEditor(next: ActivityEditor): void {
    if (request.current || loading.current || editor) return;
    setEditor(next);
    setFieldErrors({});
    setSaveError('');
    setNotice('');
  }

  function beginWrite(): void {
    request.current = true;
    onGuardChange({ isBusy: true, isDirty });
    setIsBusy(true);
    setSaveError('');
    setNotice('');
  }

  function finishWrite(retainDirty: boolean): void {
    request.current = false;
    onGuardChange({ isBusy: false, isDirty: retainDirty });
    setIsBusy(false);
  }

  async function save(): Promise<void> {
    if (!editor || request.current || loading.current) return;
    const interviewSchema = editor.type === 'interview' && editor.id
      && !hasInterviewScheduleChanged(editor.values, editor.baseline) ? interviewFields : interviewInput;
    const validation = editor.type === 'interview'
      ? interviewSchema.safeParse(editor.values) : entryInput.safeParse(editor.values);
    if (!validation.success) {
      const errors: Record<string, string> = {};
      for (const issue of validation.error.issues) errors[String(issue.path[0])] = issue.message;
      setFieldErrors(errors);
      setSaveError('Review the highlighted fields. Your input is retained.');
      return;
    }
    beginWrite();
    let saved = false;
    try {
      const result = await persistEditor(client, applicationId, editor);
      if (!result.ok) {
        setSaveError(result.message);
        return;
      }
      saved = true;
      const savedInterview = editor.type === 'interview';
      setEditor(null);
      setFieldErrors({});
      setNotice('Saved locally.');
      await load();
      if (savedInterview) onInterviewChange?.();
    } catch {
      setSaveError('Could not save. Your input is retained; retry or cancel.');
    } finally {
      finishWrite(saved ? false : isDirty);
    }
  }

  async function confirmDelete(): Promise<void> {
    if (!deleteTarget || request.current) return;
    beginWrite();
    try {
      const result = await client.removeEntry(applicationId, deleteTarget.id);
      if (!result.ok) {
        setSaveError(result.message);
        return;
      }
      setDeleteTarget(null);
      setNotice('Entry deleted. System history is retained.');
      await load();
    } catch {
      setSaveError('Could not delete this entry. Retry or cancel.');
    } finally {
      finishWrite(false);
    }
  }

  function cancelEditor(): void {
    if (request.current) return;
    if (isDirty) setIsDiscardOpen(true);
    else setEditor(null);
  }

  return {
    bundle, isLoading, loadError, saveError, notice, isBusy, editor, fieldErrors,
    deleteTarget, isDiscardOpen, load, save, confirmDelete, cancelEditor,
    addInterview: () => {
      const values = emptyInterview();
      openEditor({ type: 'interview', id: null, values, baseline: values });
    },
    editInterview: (record: Interview) => {
      const values = getInterviewInput(record);
      openEditor({ type: 'interview', id: record.id, values, baseline: values });
    },
    addEntry: () => {
      const values = emptyEntry();
      openEditor({ type: 'entry', id: null, values, baseline: values });
    },
    editEntry: (record: ApplicationEntry) => {
      const values = getEntryInput(record);
      openEditor({ type: 'entry', id: record.id, values, baseline: values });
    },
    changeInterview: (values: InterviewInput) => {
      if (request.current) return;
      setEditor((previous) => previous?.type === 'interview' ? { ...previous, values } : previous);
      setSaveError('');
    },
    changeEntry: (values: EntryInput) => {
      if (request.current) return;
      setEditor((previous) => previous?.type === 'entry' ? { ...previous, values } : previous);
      setSaveError('');
    },
    requestDelete: (entry: ApplicationEntry) => {
      if (request.current || editor) return;
      setSaveError('');
      setDeleteTarget(entry);
    },
    cancelDelete: () => { if (!request.current) setDeleteTarget(null); },
    keepEditing: () => setIsDiscardOpen(false),
    discardEditor: () => {
      if (request.current) return;
      setEditor(null);
      setIsDiscardOpen(false);
      setSaveError('');
    },
  };
}

async function persistEditor(
  client: ActivityApi,
  applicationId: string,
  editor: ActivityEditor,
): Promise<Result<Interview | ApplicationEntry>> {
  if (editor.type === 'interview') {
    const input = interviewFields.parse(editor.values);
    if (editor.id) return client.updateInterview(applicationId, editor.id, input);
    return client.createInterview(applicationId, input);
  }
  const input = entryInput.parse(editor.values);
  if (editor.id) return client.updateEntry(applicationId, editor.id, input);
  return client.createEntry(applicationId, input);
}
