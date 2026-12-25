import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { maxPdfImportBytes, pdfImportWorkerResponse } from '../../../shared/contracts/resumeImport';
import { PdfImportError } from './pdfImportError';
import { extractSanitizedPdfText } from './pdfTextExtraction';

// This entry is built as ESM separately from the CommonJS Electron main bundle.
// Use the matching installed local worker; never a CDN or a document-supplied URL.
const require = createRequire(import.meta.url);
GlobalWorkerOptions.workerSrc = pathToFileURL(require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs')).href;

class NoExternalPdfDataFactory {
  async fetch(): Promise<never> {
    throw new Error('External PDF resources are disabled.');
  }
}

async function run(): Promise<void> {
  let passwordRequested = false;
  try {
    if (!(workerData instanceof Uint8Array) || workerData.length < 1 || workerData.length > maxPdfImportBytes) {
      throw new PdfImportError('INVALID_PDF');
    }
    const task = getDocument({
      data: workerData,
      verbosity: 0,
      stopAtErrors: true,
      enableXfa: false,
      disableFontFace: true,
      useSystemFonts: false,
      useWasm: false,
      useWorkerFetch: false,
      BinaryDataFactory: NoExternalPdfDataFactory,
      disableAutoFetch: true,
      disableStream: true,
      disableRange: true,
      isOffscreenCanvasSupported: false,
      isImageDecoderSupported: false,
    });
    let rejectPassword: ((error: PdfImportError) => void) | undefined;
    const passwordFailure = new Promise<never>((_resolve, reject) => { rejectPassword = reject; });
    task.onPassword = () => {
      passwordRequested = true;
      // No password UI or retry. The extractor owns and awaits cleanup once.
      rejectPassword?.(new PdfImportError('ENCRYPTED'));
    };
    const data = await extractSanitizedPdfText({
      promise: Promise.race([task.promise, passwordFailure]),
      destroy: () => task.destroy(),
    });
    parentPort?.postMessage(pdfImportWorkerResponse.parse({ ok: true, data }));
  } catch (error) {
    const reason = passwordRequested ? 'ENCRYPTED' : error instanceof PdfImportError ? error.reason : 'FAILED';
    parentPort?.postMessage(pdfImportWorkerResponse.parse({ ok: false, reason }));
  } finally {
    parentPort?.close();
  }
}

void run();
