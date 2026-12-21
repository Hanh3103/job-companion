import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { Result } from '../../../shared/contracts/application';
import {
  saveMasterRequest, masterIdentity, removeMasterRequest, tailoredIdentity,
  copyTailoredRequest, selectMasterRequest, recordResumeAppliedRequest, type StagedMasterFile,
} from '../../../shared/contracts/resumeLibrary';
import { resumeLibraryChannels as channels } from '../../../shared/contracts/resumeLibraryChannels';
import { maxResumeFileBytes } from '../../../shared/contracts/resumeFiles';
import type { ApplicationService } from '../applications/applicationService';
import { OperationError } from '../../infrastructure/ipc/operationError';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { validateResumeFile } from './resumeFileStorage';
import {
  listResumeLibrary, listMasterSummaries, getMaster, saveMaster, removeMaster, restoreMaster,
  copyTailored, removeTailored, getSelectedMaster, selectMaster, type MasterFileBytes,
} from './resumeLibraryRepository';

interface FileStage extends MasterFileBytes {
  token: string;
  senderId: number;
  expiresAt: number;
}
function failure(error: unknown): { ok: false; code: 'VALIDATION' | 'STORAGE' | 'NOT_FOUND' | 'DENIED'; message: string } {
  if (error instanceof OperationError) return { ok: false, code: error.code, message: error.message };
  if (error instanceof z.ZodError) return { ok: false, code: 'VALIDATION', message: 'Review the resume fields and try again.' };
  return { ok: false, code: 'STORAGE', message: 'The resume operation failed. Your editor values are retained. Retry or return to the library.' };
}
export function registerResumeLibraryHandlers(database: DatabaseSync, trusted: SenderValidator, applications: ApplicationService): () => void {
  let stage: FileStage | null = null;
  let choosing = false;
  let expiry: ReturnType<typeof setTimeout> | null = null;
  let owner: WebContents | null = null;
  let generation = 0;
  function clearStage(): void {
    stage = null;
    if (expiry) clearTimeout(expiry);
    expiry = null;
  }
  function invalidate(): void {
    generation += 1;
    clearStage();
  }
  function unbindOwner(): void {
    owner?.removeListener('did-start-loading', invalidate);
    owner?.removeListener('render-process-gone', invalidate);
    owner?.removeListener('destroyed', invalidate);
    owner = null;
  }
  function bindOwner(contents: WebContents): void {
    if (owner === contents) return;
    unbindOwner();
    invalidate();
    owner = contents;
    owner.on('did-start-loading', invalidate);
    owner.on('render-process-gone', invalidate);
    owner.on('destroyed', invalidate);
  }
  const removers = [
    registerTrustedHandler(channels.recordApplied, recordResumeAppliedRequest, trusted, input => applications.recordApplied(input.applicationId, input.date, input.version)),
    registerTrustedHandler(channels.listMasters, z.undefined(), trusted, () => listMasterSummaries(database)),
    registerTrustedHandler(channels.list, z.undefined(), trusted, () => listResumeLibrary(database)),
    registerTrustedHandler(channels.get, z.string().uuid(), trusted, id => getMaster(database, id)),
    registerTrustedHandler(channels.remove, removeMasterRequest, trusted, input => removeMaster(database, input)),
    registerTrustedHandler(channels.restore, masterIdentity, trusted, input => restoreMaster(database, input)),
    registerTrustedHandler(channels.copyTailored, copyTailoredRequest, trusted, input => copyTailored(database, input)),
    registerTrustedHandler(channels.removeTailored, tailoredIdentity, trusted, input => removeTailored(database, input)),
    registerTrustedHandler(channels.getSelection, z.string().uuid(), trusted, id => getSelectedMaster(database, id)),
    registerTrustedHandler(channels.select, selectMasterRequest, trusted, input => selectMaster(database, input)),
  ];
  ipcMain.handle(channels.save, (event, payload: unknown) => {
    if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    try {
      const input = saveMasterRequest.parse(payload);
      if (stage && stage.expiresAt <= Date.now()) clearStage();
      const token = input.file.action === 'staged' ? input.file.token : null;
      const selected = token && stage?.token === token && stage.senderId === event.sender.id ? stage : undefined;
      const saved = saveMaster(database, input, selected);
      if (selected) clearStage();
      return { ok: true, data: saved };
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(channels.releaseFile, (event, payload: unknown) => {
    if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    try {
      const token = z.string().uuid().parse(payload);
      if (stage?.token === token && stage.senderId === event.sender.id) clearStage();
      return { ok: true, data: null };
    } catch (error) {
      return failure(error);
    }
  });
  ipcMain.handle(channels.chooseFile, async (event: IpcMainInvokeEvent, payload: unknown): Promise<Result<StagedMasterFile | null>> => {
    if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    const parent = BrowserWindow.fromWebContents(event.sender);
    if (payload !== undefined || !parent || choosing) return { ok: false, code: 'DENIED', message: 'A selection is open or the window is unavailable.' };
    choosing = true;
    bindOwner(event.sender);
    const requestGeneration = generation;
    try {
      const selection = await dialog.showOpenDialog(parent, {
        title: 'Choose master resume PDF', properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (!trusted(event) || requestGeneration !== generation) throw new OperationError('DENIED', 'The application window changed. Try again.');
      if (selection.canceled || !selection.filePaths[0]) return { ok: true, data: null };
      const filename = selection.filePaths[0];
      const handle = await open(filename, constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NONBLOCK));
      let bytes: Buffer;
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size < 1 || stat.size > maxResumeFileBytes) {
          throw new OperationError('VALIDATION', 'Choose a regular PDF file up to 8 MiB.');
        }
        const bounded = Buffer.alloc(maxResumeFileBytes + 1);
        let length = 0;
        while (length < bounded.length) {
          const { bytesRead } = await handle.read(bounded, length, bounded.length - length, null);
          if (!bytesRead) break;
          length += bytesRead;
        }
        bytes = bounded.subarray(0, length);
      } finally {
        await handle.close();
      }
      if (!trusted(event) || requestGeneration !== generation) throw new OperationError('DENIED', 'The application window changed. Try again.');
      const basename = path.basename(filename);
      if (path.extname(basename).toLowerCase() !== '.pdf') throw new OperationError('VALIDATION', 'Choose a PDF file.');
      validateResumeFile(basename, bytes);
      const name = basename.slice(0, -4).slice(0, 196) + basename.slice(-4);
      clearStage();
      stage = { name, bytes, token: randomUUID(), senderId: event.sender.id, expiresAt: Date.now() + 15 * 60 * 1000 };
      expiry = setTimeout(clearStage, 15 * 60 * 1000);
      return { ok: true, data: { token: stage.token, file: { name, size: bytes.length, updatedAt: new Date().toISOString() } } };
    } catch (error) {
      return failure(error);
    } finally {
      choosing = false;
    }
  });
  return () => {
    invalidate();
    unbindOwner();
    for (const remove of removers) remove();
    ipcMain.removeHandler(channels.save);
    ipcMain.removeHandler(channels.releaseFile);
    ipcMain.removeHandler(channels.chooseFile);
  };
}
