import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import path from 'node:path';
import { maxPdfImportBytes, pdfImportTimeoutMilliseconds } from '../../../shared/contracts/resumeImport';
import { PdfImportError } from './pdfImportError';

export function validatePdfImportBytes(bytes: Uint8Array): void {
  if (bytes.length < 1 || bytes.length > maxPdfImportBytes) throw new PdfImportError('TOO_LARGE');
  if (Buffer.from(bytes.subarray(0, 5)).toString('ascii') !== '%PDF-') throw new PdfImportError('INVALID_PDF');
}

async function readBoundedPdfFile(filename: string, signal: AbortSignal): Promise<Uint8Array> {
  // Do not open UNC/device paths or URI-shaped paths. Mounted network drives
  // remain an operating-system concern; no URL is ever passed to the parser.
  if (filename.startsWith('\\\\') || filename.startsWith('//') || /^[a-z][a-z0-9+.-]*:\/\//i.test(filename)
    || path.extname(filename).toLowerCase() !== '.pdf') throw new PdfImportError('INVALID_PDF');
  signal.throwIfAborted();
  const handle = await open(filename, constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NONBLOCK));
  try {
    const stat = await handle.stat();
    signal.throwIfAborted();
    if (!stat.isFile()) throw new PdfImportError('INVALID_PDF');
    if (stat.size < 1 || stat.size > maxPdfImportBytes) throw new PdfImportError('TOO_LARGE');
    const bounded = Buffer.alloc(maxPdfImportBytes + 1);
    let length = 0;
    while (length < bounded.length) {
      signal.throwIfAborted();
      const { bytesRead } = await handle.read(bounded, length, bounded.length - length, null);
      if (!bytesRead) break;
      length += bytesRead;
    }
    signal.throwIfAborted();
    const bytes = bounded.subarray(0, length);
    validatePdfImportBytes(bytes);
    return Uint8Array.from(bytes);
  } finally {
    await handle.close();
  }
}

let pendingRead = false;

export async function readPdfImportFile(filename: string, signal: AbortSignal): Promise<Uint8Array> {
  signal.throwIfAborted();
  // An OS filesystem operation cannot always be interrupted. Keep at most one
  // outstanding read even if its user-visible deadline has already expired.
  if (pendingRead) throw new PdfImportError('FAILED');
  pendingRead = true;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  const reading = readBoundedPdfFile(filename, controller.signal).finally(() => { pendingRead = false; });
  const interrupted = new Promise<never>((_resolve, reject) => {
    cancel = () => {
      controller.abort();
      reject(new PdfImportError('FAILED'));
    };
    signal.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(() => {
      controller.abort();
      reject(new PdfImportError('TIMEOUT'));
    }, pdfImportTimeoutMilliseconds);
    if (signal.aborted) cancel();
  });
  try {
    return await Promise.race([reading, interrupted]);
  } finally {
    if (timer) clearTimeout(timer);
    if (cancel) signal.removeEventListener('abort', cancel);
  }
}
