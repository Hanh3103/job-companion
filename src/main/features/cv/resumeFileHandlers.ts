import { BrowserWindow, dialog, ipcMain } from 'electron';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import {
  maxResumeFileBytes,
  resumeFileChannels,
  resumeFileTarget,
} from '../../../shared/contracts/resumeFiles';
import { OperationError } from '../../infrastructure/ipc/operationError';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { getResumeFile, saveResumeFile } from './resumeFileStorage';

export function registerResumeFileHandlers(
  db: DatabaseSync,
  trusted: SenderValidator,
): () => void {
  const removeGet = registerTrustedHandler(
    resumeFileChannels.get,
    resumeFileTarget,
    trusted,
    (target) => getResumeFile(db, target),
  );
  let isChoosingFile = false;

  ipcMain.handle(resumeFileChannels.choose, async (event, payload: unknown) => {
    if (!trusted(event)) {
      return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    }

    const parsed = resumeFileTarget.safeParse(payload);
    if (!parsed.success) {
      return { ok: false, code: 'VALIDATION', message: 'Invalid resume destination.' };
    }

    const parent = BrowserWindow.fromWebContents(event.sender);
    if (!parent || isChoosingFile) {
      return {
        ok: false,
        code: 'DENIED',
        message: 'A file selection is already open or the window is unavailable.',
      };
    }

    isChoosingFile = true;

    try {
      const selection = await dialog.showOpenDialog(parent, {
        title: 'Choose resume file',
        properties: ['openFile'],
        filters: [{ name: 'Resume', extensions: ['pdf', 'doc', 'docx'] }],
      });

      if (!trusted(event)) {
        return { ok: false, code: 'DENIED', message: 'The application window changed. Try again.' };
      }

      if (selection.canceled || !selection.filePaths[0]) {
        return {
          ok: true,
          data: { cancelled: true, file: getResumeFile(db, parsed.data) },
        };
      }

      const filename = selection.filePaths[0];
      const descriptor = await open(
        filename,
        constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NONBLOCK),
      );
      let bytes: Buffer;

      try {
        const stat = await descriptor.stat();
        if (!stat.isFile() || stat.size < 1 || stat.size > maxResumeFileBytes) {
          throw new OperationError('VALIDATION', 'Choose a regular resume file up to 8 MiB.');
        }

        const bounded = Buffer.alloc(maxResumeFileBytes + 1);
        let length = 0;

        while (length < bounded.length) {
          const { bytesRead: count } = await descriptor.read(
            bounded,
            length,
            bounded.length - length,
            null,
          );
          if (!count) break;
          length += count;
        }

        bytes = bounded.subarray(0, length);
      } finally {
        await descriptor.close();
      }

      if (!trusted(event)) {
        return { ok: false, code: 'DENIED', message: 'The application window changed. Try again.' };
      }

      return {
        ok: true,
        data: {
          cancelled: false,
          file: saveResumeFile(db, parsed.data, path.basename(filename), bytes),
        },
      };
    } catch (error) {
      if (error instanceof OperationError) {
        return { ok: false, code: error.code, message: error.message };
      }

      return {
        ok: false,
        code: 'STORAGE',
        message: 'Cannot store this resume. The previous saved file is unchanged.',
      };
    } finally {
      isChoosingFile = false;
    }
  });

  return () => {
    removeGet();
    ipcMain.removeHandler(resumeFileChannels.choose);
  };
}
