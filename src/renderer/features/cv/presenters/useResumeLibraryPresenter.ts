import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { LibraryFileReplacement, LibraryPdfFilesApi, OpenLibraryPdfRequest } from '../../../../shared/contracts/libraryPdfFiles';
import { libraryPdfFilesClient } from '../libraryPdfFilesClient';
import { pdfImportDraft, type ResumeImportApi } from '../../../../shared/contracts/resumeImport';
import { resumeImportClient } from '../resumeImportClient';
import { matchesPdfImportTarget } from '../models/pdfImportTarget';
import type { Result } from '../../../../shared/contracts/application';
import {
  emptyMasterFields, masterFields, type MasterFields, type MasterResume, type MasterSummary,
  type ResumeLibraryApi, type ResumeLibrarySnapshot, type SaveMasterRequest,
  type StagedMasterFile, type TailoredSummary,
} from '../../../../shared/contracts/resumeLibrary';
import type { ResumeFile } from '../../../../shared/contracts/resumeFiles';
import type { ResumeDuplicatesApi } from '../../../../shared/contracts/resumeDuplicates';
import type { ActivityGuard } from '../../activity/presenters/useActivityPresenter';
import { resumeLibraryClient } from '../resumeLibraryClient';
import { resumeDuplicatesClient } from '../resumeDuplicatesClient';
import { useResumeDuplicatesPresenter } from './useResumeDuplicatesPresenter';

export interface MasterEditorState {
  operationId: string;
  id: string;
  revision: number | null;
  fields: MasterFields;
  baseline: MasterFields;
  originalFile: ResumeFile | null;
  fileChange: SaveMasterRequest['file'];
  staged: StagedMasterFile | null;
}
interface Confirmation {
  title: string;
  message: string;
  label: string;
  execute: () => void;
}
function values(master: MasterResume): MasterFields {
  return { title: master.title, focus: master.focus, latex: master.latex, text: master.text, notes: master.notes };
}
export function masterEditorIsDirty(editor: MasterEditorState | null, unconfirmed: boolean): boolean {
  return Boolean(editor && (unconfirmed || editor.fileChange.action !== 'keep'
    || JSON.stringify(editor.fields) !== JSON.stringify(editor.baseline)));
}
export function useResumeLibraryPresenter(
  onGuardChange: (guard: ActivityGuard) => void,
  client: ResumeLibraryApi = resumeLibraryClient,
  importer: ResumeImportApi = resumeImportClient,
  pdfFiles: LibraryPdfFilesApi = libraryPdfFilesClient,
  duplicatesClient: ResumeDuplicatesApi = resumeDuplicatesClient,
) {
  const [snapshot, setSnapshot] = useState<ResumeLibrarySnapshot>({ masters: [], tailored: [] });
  const [editor, setEditor] = useState<MasterEditorState | null>(null);
  const [pendingPdf, setPendingPdf] = useState<StagedMasterFile | null>(null);
  const pendingToken = useRef<string | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [isImportingPdf, setIsImportingPdf] = useState(false);
  const editorRef = useRef(editor);
  const importGeneration = useRef(0);
  useLayoutEffect(() => { editorRef.current = editor; }, [editor]);
  useEffect(() => () => { importGeneration.current += 1; }, []);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [unconfirmed, setUnconfirmed] = useState(false);
  const alive = useRef(true);
  const locked = useRef(false);
  const token = useRef<string | null>(null);
  const attempts = useRef<Array<Pick<SaveMasterRequest, 'id' | 'operationId' | 'file'>>>([]);
  const copyIdentity = useRef<{ key: string; id: string } | null>(null);
  const duplicates = useResumeDuplicatesPresenter({
    onDeleted: result => {
      setNotice(`Deleted ${result.deletedCount} unused duplicate ${result.deletedCount === 1 ? 'master' : 'masters'}. Retained masters and application links were unchanged.`);
    },
    onRefreshLibrary: refresh,
  }, duplicatesClient);
  const isDirty = masterEditorIsDirty(editor, unconfirmed);
  const libraryBusy = isBusy || duplicates.isBusy;

  useLayoutEffect(() => {
    onGuardChange({ isBusy: libraryBusy || isLoading || Boolean(pendingPdf), isDirty });
  }, [libraryBusy, isLoading, isDirty, pendingPdf, onGuardChange]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      onGuardChange({ isBusy: false, isDirty: false });
      if (token.current) void client.releaseFile(token.current).catch(() => undefined);
      if (pendingToken.current) void client.releaseFile(pendingToken.current).catch(() => undefined);
    };
  }, [client, onGuardChange]);

  async function refresh(): Promise<void> {
    setIsLoading(true);
    setLoadError('');
    try {
      const result = await client.list();
      if (!alive.current) return;
      if (!result.ok) { setLoadError(result.message); return; }
      setSnapshot(result.data);
    } catch {
      if (alive.current) setLoadError('Cannot refresh the library. Retry loading your saved resumes.');
    } finally {
      if (alive.current) setIsLoading(false);
    }
  }
  useEffect(() => { void refresh(); }, [client]);

  async function mutate(action: () => Promise<Result<unknown>>, success: string): Promise<void> {
    if (locked.current) return;
    locked.current = true;
    setIsBusy(true);
    setError('');
    try {
      const result = await action();
      if (!alive.current) return;
      if (!result.ok) { setError(result.message); return; }
      setConfirmation(null);
      setNotice(success);
      await refresh();
    } catch {
      if (alive.current) setError('The operation could not be confirmed. Refresh the library before retrying.');
    } finally {
      locked.current = false;
      if (alive.current) setIsBusy(false);
    }
  }
  function add(): void {
    if (locked.current || isLoading) return;
    const fields = emptyMasterFields();
    setEditor({ operationId: crypto.randomUUID(), id: crypto.randomUUID(), revision: null, fields, baseline: fields,
      originalFile: null, fileChange: { action: 'keep' }, staged: null });
    setUnconfirmed(false);
    setError('');
    setNotice('');
  }
  async function edit(id: string): Promise<void> {
    if (locked.current || isLoading) return;
    locked.current = true;
    setIsBusy(true);
    setError('');
    try {
      const result = await client.get(id);
      if (!alive.current) return;
      if (!result.ok) { setError(result.message); return; }
      const fields = values(result.data);
      setEditor({ operationId: crypto.randomUUID(), id, revision: result.data.revision, fields, baseline: fields,
        originalFile: result.data.file, fileChange: { action: 'keep' }, staged: null });
      setUnconfirmed(false);
      setNotice('');
    } catch {
      if (alive.current) setError('Cannot open this resume. Refresh the library and try again.');
    } finally {
      locked.current = false;
      if (alive.current) setIsBusy(false);
    }
  }
  function releaseStage(): void {
    if (token.current) void client.releaseFile(token.current).catch(() => undefined);
    token.current = null;
  }
  function closeEditor(): void {
    releaseStage();
    attempts.current = [];
    setEditor(null);
    setUnconfirmed(false);
    setError('');
    setConfirmation(null);
    void refresh();
  }
  function back(): void {
    if (locked.current) return;
    if (isDirty) {
      setConfirmation({ title: 'Discard unsaved resume changes?', message: 'The saved resume stays unchanged. Unsaved text and the staged PDF will be discarded.', label: 'Discard changes', execute: closeEditor });
    } else closeEditor();
  }
  function change(field: keyof MasterFields, value: string): void {
    if (locked.current) return;
    setEditor(previous => previous ? { ...previous, operationId: crypto.randomUUID(), fields: { ...previous.fields, [field]: value } } : null);
    setError('');
  }
  function clearSource(field: 'latex' | 'text' | 'notes'): void {
    if (locked.current || !editor?.fields[field]) return;
    setConfirmation({ title: 'Clear this editor content?', message: 'This changes the draft only. The saved resume changes only after Save.', label: 'Clear content', execute: () => { change(field, ''); setConfirmation(null); } });
  }
  function acceptPdf(staged: StagedMasterFile): void {
    if (!alive.current || !editorRef.current) {
      void client.releaseFile(staged.token).catch(() => undefined);
      return;
    }
    const previousToken = token.current;
    token.current = staged.token;
    pendingToken.current = null;
    setPendingPdf(null);
    setEditor(previous => previous ? { ...previous, operationId: crypto.randomUUID(), staged,
      fileChange: { action: 'staged', token: staged.token } } : null);
    if (previousToken && previousToken !== staged.token) void client.releaseFile(previousToken).catch(() => undefined);
  }
  function cancelPendingPdf(): void {
    if (pendingToken.current) void client.releaseFile(pendingToken.current).catch(() => undefined);
    pendingToken.current = null;
    setPendingPdf(null);
    void refresh();
  }
  async function replacedPdf(_replacement: LibraryFileReplacement): Promise<void> {
    cancelPendingPdf();
    setNotice('The selected saved PDF was replaced. Current editor values, its attachment, resume text, and application links were kept.');
  }
  async function choosePdf(): Promise<void> {
    if (locked.current || pendingToken.current || !editor) return;
    if (unconfirmed) { setError('Check the saved copy or retry Save before choosing another PDF. Your editor values are retained.'); return; }
    const target = editorRef.current;
    locked.current = true;
    setIsBusy(true);
    setError('');
    try {
      const result = await client.chooseFile();
      if (!result.ok) { if (alive.current) setError(result.message); return; }
      const staged = result.data;
      if (!staged) return;
      if (!alive.current || editorRef.current?.id !== target?.id || editorRef.current?.operationId !== target?.operationId) {
        void client.releaseFile(staged.token).catch(() => undefined);
        return;
      }
      if (staged.conflicts?.length) {
        pendingToken.current = staged.token;
        setPendingPdf(staged);
      } else acceptPdf(staged);
    } catch {
      if (alive.current) setError('Could not choose a PDF. The saved file and editor values are unchanged.');
    } finally {
      locked.current = false;
      if (alive.current) setIsBusy(false);
    }
  }
  async function openPdf(request: OpenLibraryPdfRequest): Promise<void> {
    if (locked.current || pendingToken.current) return;
    locked.current = true;
    setIsBusy(true);
    setError('');
    try {
      const result = await pdfFiles.open(request);
      if (!alive.current) return;
      if (!result.ok) setError(result.message);
      else setNotice('Opened a temporary copy in your default PDF viewer. The original PDF is not sanitized.');
    } catch {
      if (alive.current) setError('Cannot open this PDF. The saved file and editor values are unchanged.');
    } finally {
      locked.current = false;
      if (alive.current) setIsBusy(false);
    }
  }
  async function openEditorPdf(): Promise<void> {
    const current = editorRef.current;
    if (!current || current.fileChange.action === 'clear') return;
    if (current.staged) await openPdf({ kind: 'staged', token: current.staged.token });
    else if (current.revision) await openPdf({ kind: 'master', id: current.id, revision: current.revision });
  }
  function clearPdf(): void {
    if (locked.current || !editor) return;
    setConfirmation({ title: 'Clear the attached file?', message: 'The saved file remains until you save this change.', label: 'Clear file', execute: () => {
      releaseStage();
      setEditor(previous => previous ? { ...previous, operationId: crypto.randomUUID(), staged: null, fileChange: { action: 'clear' } } : null);
      setConfirmation(null);
    } });
  }
  async function save(): Promise<void> {
    if (locked.current || !editor) return;
    const parsed = masterFields.safeParse(editor.fields);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Review the resume fields.'); return; }
    locked.current = true;
    setIsBusy(true);
    setError('');
    const wasUnconfirmed = unconfirmed;
    setUnconfirmed(true);
    try {
      const request: SaveMasterRequest = { operationId: editor.operationId, id: editor.id, revision: editor.revision, input: parsed.data, file: editor.fileChange };
      if (!attempts.current.some(attempt => attempt.operationId === request.operationId)) {
        attempts.current.push({ id: request.id, operationId: request.operationId, file: request.file });
      }
      const result = await client.save(request);
      if (!alive.current) return;
      if (!result.ok) {
        setError(result.message);
        if (result.code !== 'STORAGE') setUnconfirmed(wasUnconfirmed);
        return;
      }
      releaseStage();
      attempts.current = [];
      setEditor(null);
      setUnconfirmed(false);
      setNotice('Master resume saved locally.');
      await refresh();
    } catch {
      if (alive.current) setError('Save could not be confirmed. Your editor values remain here. Retry save or check the saved copy before continuing.');
    } finally {
      locked.current = false;
      if (alive.current) setIsBusy(false);
    }
  }
  async function checkSaved(): Promise<void> {
    if (locked.current || !editor || attempts.current.length === 0) return;
    locked.current = true;
    setIsBusy(true);
    setError('');
    try {
      const result = await client.get(editor.id);
      if (!alive.current) return;
      if (!result.ok) { setError(result.message); return; }
      const attempt = attempts.current.find(item => item.id === result.data.id && item.operationId === result.data.savedOperationId);
      if (!attempt) {
        setError('The saved entry does not confirm that attempt. Your editor values are unchanged; retry saving or reopen the current saved entry.');
        return;
      }
      const sameFile = JSON.stringify(editor.fileChange) === JSON.stringify(attempt.file);
      if (sameFile) releaseStage();
      const saved = result.data;
      setEditor(previous => previous ? {
        ...previous, revision: saved.revision, operationId: crypto.randomUUID(), baseline: values(saved),
        originalFile: saved.file,
        fileChange: sameFile ? { action: 'keep' } : previous.fileChange,
        staged: sameFile ? null : previous.staged,
      } : null);
      setUnconfirmed(false);
      setNotice('The saved copy is confirmed. Any later editor changes remain unsaved.');
    } catch {
      if (alive.current) setError('Cannot check the saved copy yet. Your editor values are retained. Retry checking.');
    } finally {
      locked.current = false;
      if (alive.current) setIsBusy(false);
    }
  }

  async function performPdfImport(): Promise<void> {
    const target = editorRef.current;
    if (!alive.current || locked.current || !target) return;
    const generation = importGeneration.current;
    locked.current = true;
    setIsBusy(true);
    setIsImportingPdf(true);
    setError('');
    setNotice('');
    try {
      const result = await importer.choosePdf();
      if (!alive.current || importGeneration.current !== generation) return;
      if (!result.ok) { setError(result.message); return; }
      if (!result.data) return;
      const parsed = pdfImportDraft.safeParse(result.data);
      if (!parsed.success) {
        setError('The PDF import response was invalid. Your current text is unchanged.');
        return;
      }
      if (!matchesPdfImportTarget(editorRef.current, target)) {
        setError('The resume changed during import. Your current text was kept. Import again into the current editor.');
        return;
      }
      setEditor(previous => previous && matchesPdfImportTarget(previous, target) ? {
        ...previous,
        operationId: crypto.randomUUID(),
        fields: { ...previous.fields, text: parsed.data.text },
      } : previous);
      const counts = parsed.data.redactions;
      const summary = 'Removed common details: ' + counts.email + ' email, ' + counts.phone
        + ' phone, ' + counts.url + ' URL, ' + counts.address + ' address, ' + counts.id + ' ID matches.';
      const lowText = parsed.data.warnings.includes('LOW_TEXT')
        ? ' Very little text was found; check for missing or scanned pages.' : '';
      setNotice('PDF text imported into the draft, not saved. Review all personal details and layout before Save. '
        + summary + lowText);
    } catch {
      if (alive.current && importGeneration.current === generation) {
        setError('PDF import could not be completed. Your existing text and saved resume are unchanged.');
      }
    } finally {
      locked.current = false;
      if (alive.current && importGeneration.current === generation) {
        setIsBusy(false);
        setIsImportingPdf(false);
      }
    }
  }

  function importPdf(): void {
    if (locked.current || !editor) return;
    if (editor.fields.text.trim()) {
      setConfirmation({
        title: 'Replace the reviewed-text draft from PDF?',
        message: 'Import replaces only the reviewed text after successful extraction. Existing PDF attachments, LaTeX, and notes remain unchanged. Cancel or failure keeps the current text. Nothing is saved until Save.',
        label: 'Choose PDF to import',
        execute: () => {
          setConfirmation(null);
          void performPdfImport();
        },
      });
      return;
    }
    void performPdfImport();
  }

  async function copyLatex(): Promise<void> {
    if (!editor?.fields.latex.trim() || locked.current) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(editor.fields.latex);
      if (alive.current) setNotice('LaTeX source copied.');
    } catch {
      if (alive.current) setError('Clipboard copy failed. Select the LaTeX text and copy it manually.');
    }
  }
  function requestRemoveMaster(master: MasterSummary): void {
    const mode = master.usageCount > 0 ? 'archive' : 'delete';
    const label = mode === 'archive' ? 'Archive master' : 'Delete master';
    setError('');
    setConfirmation({ title: label + '?', label,
      message: mode === 'archive' ? 'Existing application links remain usable. This master will no longer be available for new selections.' : 'This deletes the master entry and its stored sources. It cannot be undone.',
      execute: () => { void mutate(() => client.remove({ id: master.id, revision: master.revision, mode }), mode === 'archive' ? 'Master archived. Existing links are unchanged.' : 'Unused master deleted.'); },
    });
  }
  function requestRemoveTailored(item: TailoredSummary): void {
    setError('');
    setConfirmation({ title: 'Remove tailored upload?', label: 'Remove upload',
      message: 'This removes only the uploaded file. The application, text draft, recorded applied date, and tracking statuses stay unchanged.',
      execute: () => { void mutate(() => client.removeTailored({ applicationId: item.applicationId, version: item.file.version }), 'Tailored upload removed.'); },
    });
  }
  function copyTailored(item: TailoredSummary): void {
    const key = item.applicationId + ':' + item.file.version;
    if (copyIdentity.current?.key !== key) copyIdentity.current = { key, id: crypto.randomUUID() };
    const id = copyIdentity.current.id;
    void mutate(async () => {
      const result = await client.copyTailored({ applicationId: item.applicationId, version: item.file.version, id });
      if (result.ok) copyIdentity.current = null;
      return result;
    }, 'Copied to Master. The application upload is unchanged. Add reviewed text before assessing fit.');
  }
  return {
    snapshot, editor, confirmation, isLoading, isBusy: libraryBusy || Boolean(pendingPdf), isDirty, loadError, error, notice,
    pendingPdf, acceptPdf, replacedPdf, cancelPendingPdf, openPdf, openEditorPdf,
    currentFileOwner: editor?.revision ? { kind: 'master' as const, id: editor.id, revision: editor.revision } : null,
    refresh, add, edit, back, change, clearSource, choosePdf, clearPdf, save, copyLatex, checkSaved,
    importPdf, isImportingPdf,
    canCheckSaved: unconfirmed && attempts.current.some(attempt => attempt.id === editor?.id),
    refreshLibrary: () => { if (!locked.current && !duplicates.isBusy) { setConfirmation(null); setError(''); void refresh(); } },
    duplicates,
    detectDuplicates: () => {
      if (locked.current || isLoading || duplicates.isBusy) return;
      setError('');
      setNotice('');
      void duplicates.open();
    },
    requestRemoveMaster, requestRemoveTailored, copyTailored,
    restore: (master: MasterSummary) => { void mutate(() => client.restore({ id: master.id, revision: master.revision }), 'Master restored.'); },
    cancelConfirmation: () => { if (!locked.current) { setConfirmation(null); setError(''); } },
    dismissNotice: () => setNotice(''),
  };
}
export type ResumeLibraryPresenter = ReturnType<typeof useResumeLibraryPresenter>;
