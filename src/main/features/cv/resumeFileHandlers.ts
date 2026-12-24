import { BrowserWindow, dialog, ipcMain } from 'electron';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { maxResumeFileBytes, resumeFileChannels, resumeFileTarget, chooseResumeFileRequest } from '../../../shared/contracts/resumeFiles';
import { OperationError } from '../../infrastructure/ipc/operationError';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { getResumeFile, saveResumeFile, validateResumeFile } from './resumeFileStorage';
import { findLibraryFileMatches } from './libraryFileMatches';
import { LibraryPdfStages } from './libraryPdfStages';

export function registerResumeFileHandlers(db: DatabaseSync, trusted: SenderValidator, stages: LibraryPdfStages): () => void {
  const removeGet = registerTrustedHandler(resumeFileChannels.get, resumeFileTarget, trusted, target => getResumeFile(db, target));
  let choosing = false;
  ipcMain.handle(resumeFileChannels.choose, async (event, payload: unknown) => {
    if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    const parsed = chooseResumeFileRequest.safeParse(payload);
    if (!parsed.success) return { ok: false, code: 'VALIDATION', message: 'Invalid resume destination.' };
    const parent = BrowserWindow.fromWebContents(event.sender);
    if (!parent || choosing) return { ok: false, code: 'DENIED', message: 'A file selection is already open or the window is unavailable.' };
    choosing = true;
    const generation = stages.bind(event.sender);
    try {
      const selection = await dialog.showOpenDialog(parent, { title: 'Choose resume file', properties: ['openFile'], filters: [{ name: 'Resume', extensions: ['pdf', 'doc', 'docx'] }] });
      if (!trusted(event) || !stages.isCurrent(event.sender, generation)) return { ok: false, code: 'DENIED', message: 'The application window changed. Try again.' };
      if (selection.canceled || !selection.filePaths[0]) return { ok: true, data: { cancelled: true, file: getResumeFile(db, parsed.data.target) } };
      const filename = selection.filePaths[0];
      const fd = await open(filename, constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NONBLOCK));
      let bytes: Buffer;
      try {
        const stat = await fd.stat();
        if (!stat.isFile() || stat.size < 1 || stat.size > maxResumeFileBytes) throw new OperationError('VALIDATION', 'Choose a regular resume file up to 8 MiB.');
        const bounded = Buffer.alloc(maxResumeFileBytes + 1);
        let length = 0;
        while (length < bounded.length) {
          const { bytesRead: count } = await fd.read(bounded, length, bounded.length - length, null);
          if (!count) break;
          length += count;
        }
        bytes = bounded.subarray(0, length);
      } finally { await fd.close(); }
      if (!trusted(event) || !stages.isCurrent(event.sender, generation)) return { ok: false, code: 'DENIED', message: 'The application window changed. Try again.' };
      const basename = path.basename(filename);
      const extension = path.extname(basename);
      const name = basename.slice(0, -extension.length).slice(0, 200 - extension.length) + extension;
      validateResumeFile(name, bytes);
      if (extension.toLowerCase() === '.pdf' && parsed.data.target.slot === 'tailored' && findLibraryFileMatches(db, name, bytes.length).length) {
        const pending = stages.add(db, event.sender.id, { name, bytes }, { applicationId: parsed.data.target.applicationId, expectedVersion: parsed.data.expectedVersion });
        return { ok: true, data: { cancelled: false, file: getResumeFile(db, parsed.data.target), pending } };
      }
      return { ok: true, data: { cancelled: false, file: saveResumeFile(db, parsed.data.target, name, bytes, parsed.data.expectedVersion) } };
    } catch (error) {
      return { ok: false, code: error instanceof OperationError ? error.code : 'STORAGE', message: error instanceof OperationError ? error.message : 'Cannot store this resume. The previous saved file is unchanged.' };
    } finally { choosing = false; }
  });
  return () => { removeGet(); ipcMain.removeHandler(resumeFileChannels.choose); };
}
