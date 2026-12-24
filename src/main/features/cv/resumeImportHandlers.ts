import { BrowserWindow, dialog, ipcMain, type WebContents } from 'electron';
import type { Result } from '../../../shared/contracts/application';
import {
  pdfImportDraft,
  pdfImportMessages,
  pdfImportRequest,
  resumeImportChannel,
  type PdfImportDraft,
} from '../../../shared/contracts/resumeImport';
import type { SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { PdfImportError } from './pdfImportError';
import { readPdfImportFile } from './pdfImportFile';
import { runPdfImportWorker } from './pdfImportWorkerClient';

interface ActiveImport {
  controller: AbortController;
  sender: WebContents;
  invalidate: () => void;
}

export function registerResumeImportHandlers(trusted: SenderValidator): () => void {
  let active: ActiveImport | null = null;
  let disposed = false;
  ipcMain.handle(resumeImportChannel, async (event, payload: unknown): Promise<Result<PdfImportDraft | null>> => {
    if (disposed || !trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    if (!pdfImportRequest.safeParse(payload).success) return { ok: false, code: 'VALIDATION', message: 'Invalid PDF import request.' };
    const parent = BrowserWindow.fromWebContents(event.sender);
    if (!parent || active) return { ok: false, code: 'DENIED', message: 'A PDF import is already open or the window is unavailable.' };
    const controller = new AbortController();
    const invalidate = () => controller.abort();
    const sender = event.sender;
    active = { controller, sender, invalidate };
    sender.on('did-start-loading', invalidate);
    sender.on('render-process-gone', invalidate);
    sender.on('destroyed', invalidate);

    function isCurrent(): boolean {
      return !disposed && !controller.signal.aborted && trusted(event);
    }

    try {
      const selection = await dialog.showOpenDialog(parent, {
        title: 'Import reviewed text from PDF',
        properties: ['openFile'],
        filters: [{ name: 'PDF', extensions: ['pdf'] }],
      });
      if (!isCurrent()) return { ok: false, code: 'DENIED', message: 'The application window changed. Try importing again.' };
      if (selection.canceled || !selection.filePaths[0]) return { ok: true, data: null };
      const bytes = await readPdfImportFile(selection.filePaths[0], controller.signal);
      if (!isCurrent()) return { ok: false, code: 'DENIED', message: 'The application window changed. Try importing again.' };
      const draft = await runPdfImportWorker(bytes, controller.signal);
      if (!isCurrent()) return { ok: false, code: 'DENIED', message: 'The application window changed. Try importing again.' };
      // Only this validated, sanitized payload crosses into the renderer.
      return { ok: true, data: pdfImportDraft.parse(draft) };
    } catch (error) {
      if (!isCurrent()) return { ok: false, code: 'DENIED', message: 'PDF import was canceled because the application window changed.' };
      const reason = error instanceof PdfImportError ? error.reason : 'FAILED';
      return { ok: false, code: reason === 'FAILED' ? 'STORAGE' : 'VALIDATION', message: pdfImportMessages[reason] };
    } finally {
      sender.removeListener('did-start-loading', invalidate);
      sender.removeListener('render-process-gone', invalidate);
      sender.removeListener('destroyed', invalidate);
      if (active?.controller === controller) active = null;
    }
  });
  return () => {
    disposed = true;
    active?.controller.abort();
    ipcMain.removeHandler(resumeImportChannel);
  };
}
