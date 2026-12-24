import { useEffect, useRef, useState } from 'react';
import { sameLibraryOwner, type LibraryFileOwner, type LibraryFileReplacement } from '../../../../shared/contracts/libraryPdfFiles';
import type { StagedMasterFile } from '../../../../shared/contracts/resumeLibrary';
import { libraryPdfFilesClient as client } from '../libraryPdfFilesClient';
import { PdfChoiceError } from '../models/pdfChoiceError';

export interface PdfConflictProps {
  stage: StagedMasterFile;
  currentOwner: LibraryFileOwner | null;
  onAccept: (stage: StagedMasterFile) => void | Promise<void>;
  onReplaced: (replacement: LibraryFileReplacement) => void | Promise<void>;
  onCancel: () => void;
}
export function useLibraryPdfConflictPresenter(props: PdfConflictProps) {
  const [stage, setStage] = useState(props.stage);
  const [name, setName] = useState(props.stage.file.name);
  const [selection, setSelection] = useState('0');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState<(() => Promise<void>) | null>(null);
  const locked = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const matches = stage.conflicts ?? [];
  const selected = matches[Number(selection)];
  const replaceOnSave = Boolean(selected && props.currentOwner?.kind === 'master' && sameLibraryOwner(props.currentOwner, selected.owner));
  async function perform(action: () => Promise<void>): Promise<void> {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    setRetry(null);
    try { await action(); }
    catch (error) {
      if (alive.current) {
        setError(error instanceof PdfChoiceError ? error.message : 'The result could not be confirmed. Retry the same action before making a different choice. A replacement may already be saved.');
        if (!(error instanceof PdfChoiceError) || error.retryable) setRetry(() => () => perform(action));
      }
    } finally {
      locked.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function replace(): Promise<void> {
    if (!selected || retry) return;
    const owner = selected.owner;
    const staged = replaceOnSave;
    await perform(async () => {
      if (staged && JSON.stringify(owner) !== JSON.stringify(props.currentOwner)) {
        setError('This master changed since the editor opened. Cancel and reopen it before replacing its PDF.');
        return;
      }
      if (staged) {
        const result = await client.approve({ token: stage.token, owner });
        if (!alive.current) return;
        if (!result.ok) { if (result.code === 'STORAGE') throw new Error('Unconfirmed'); setError(result.message); return; }
        await props.onAccept(result.data);
      } else {
        const result = await client.replace({ token: stage.token, owner });
        if (!alive.current) return;
        if (!result.ok) { if (result.code === 'STORAGE') throw new Error('Unconfirmed'); setError(result.message); return; }
        await props.onReplaced(result.data);
      }
    });
  }
  async function rename(): Promise<void> {
    if (retry) return;
    await perform(async () => {
      const result = await client.rename({ token: stage.token, name });
      if (!alive.current) return;
      if (!result.ok) { setError(result.message); return; }
      setStage(result.data);
      setName(result.data.file.name);
      setSelection('0');
      if (result.data.conflicts?.length) {
        setError('That filename and size also exist. Choose another name or explicitly replace a matching saved file.');
        return;
      }
      // Retrying this closure renames only until attachment starts; after that retry the exact attachment.
      try { await props.onAccept(result.data); }
      catch (error) {
        setError(error instanceof PdfChoiceError ? error.message : 'Adding this renamed PDF could not be confirmed. Retry adding it before making another choice.');
        if (!(error instanceof PdfChoiceError) || error.retryable) setRetry(() => () => perform(() => Promise.resolve(props.onAccept(result.data))));
      }
    });
  }
  return { stage, name, setName, selection, setSelection, selected, matches, error, busy, retry,
    replaceOnSave, replace, rename, cancel: () => { if (!locked.current) props.onCancel(); } };
}
