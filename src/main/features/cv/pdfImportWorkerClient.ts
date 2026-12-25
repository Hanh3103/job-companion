import path from 'node:path';
import { Worker } from 'node:worker_threads';
import {
  pdfImportTimeoutMilliseconds,
  pdfImportWorkerResponse,
  type PdfImportDraft,
} from '../../../shared/contracts/resumeImport';
import { PdfImportError } from './pdfImportError';

export function runPdfImportWorker(bytes: Uint8Array, signal: AbortSignal): Promise<PdfImportDraft> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'pdfImportWorker.mjs'), {
      workerData: bytes,
      resourceLimits: { maxOldGenerationSizeMb: 192, maxYoungGenerationSizeMb: 32, stackSizeMb: 4 },
      // A worker is for responsiveness and bounded lifetime, not an OS sandbox.
      // Do not inherit debugger flags, environment secrets, or parser logs.
      execArgv: [],
      env: {},
      stdout: true,
      stderr: true,
    });
    worker.stdout?.resume();
    worker.stderr?.resume();
    let settled = false;
    const timer = setTimeout(() => finish(new PdfImportError('TIMEOUT')), pdfImportTimeoutMilliseconds);
    const abort = () => finish(new PdfImportError('FAILED'));

    function finish(error?: PdfImportError, data?: PdfImportDraft): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      // Termination stops parsing instead of merely racing an unresolved promise.
      void worker.terminate().then(() => {
        if (error) reject(error);
        else if (data) resolve(data);
        else reject(new PdfImportError('FAILED'));
      }, () => reject(new PdfImportError('FAILED')));
    }

    signal.addEventListener('abort', abort, { once: true });
    worker.once('message', (payload: unknown) => {
      const parsed = pdfImportWorkerResponse.safeParse(payload);
      if (!parsed.success) { finish(new PdfImportError('FAILED')); return; }
      if (!parsed.data.ok) { finish(new PdfImportError(parsed.data.reason)); return; }
      finish(undefined, parsed.data.data);
    });
    worker.once('error', () => finish(new PdfImportError('FAILED')));
    worker.once('exit', () => { if (!settled) finish(new PdfImportError('FAILED')); });
    if (signal.aborted) abort();
  });
}
