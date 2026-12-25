import {
  maxPdfImportPages,
  maxPdfRawCharacters,
  pdfImportDraft,
  type PdfImportDraft,
} from '../../../shared/contracts/resumeImport';
import { PdfImportError } from './pdfImportError';
import { sanitizeResumeText } from './sanitizeResumeText';

export interface PdfTextPage {
  getTextContent(): Promise<{ items: unknown[] }>;
  cleanup(): unknown;
}
export interface PdfTextDocument {
  numPages: number;
  getMetadata(): Promise<{ info: unknown }>;
  getPage(page: number): Promise<PdfTextPage>;
}
export interface PdfTextLoadingTask {
  promise: Promise<PdfTextDocument>;
  destroy(): Promise<void>;
}
interface TextPosition {
  x: number;
  y: number;
  width: number;
}
function textPosition(item: Record<string, unknown>): TextPosition | null {
  const transform = item.transform;
  if (!Array.isArray(transform) || transform.length < 6) return null;
  const x: unknown = transform[4];
  const y: unknown = transform[5];
  if (typeof x !== 'number' || typeof y !== 'number' || typeof item.width !== 'number'
    || !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(item.width)) return null;
  return { x, y, width: item.width };
}
export function joinPdfTextItems(items: readonly unknown[]): string {
  const parts: string[] = [];
  let length = 0;
  let previous: TextPosition | null = null;
  let previousEndedLine = true;
  for (const value of items) {
    if (!value || typeof value !== 'object' || !('str' in value) || typeof value.str !== 'string') continue;
    const item = value as Record<string, unknown>;
    const position = textPosition(item);
    // Contiguous glyph runs must stay joined so split emails/URLs are scrubbed.
    const adjacent = position && previous && Math.abs(position.y - previous.y) <= 1
      && Math.abs(position.x - previous.x - previous.width) <= 1;
    const separator = previousEndedLine ? '' : position && previous && Math.abs(position.y - previous.y) > 1 ? '\n' : adjacent ? '' : ' ';
    const end = item.hasEOL === true ? '\n' : '';
    length += separator.length + value.str.length + end.length;
    if (length > maxPdfRawCharacters) throw new PdfImportError('TOO_LARGE');
    parts.push(separator, value.str, end);
    previous = position;
    previousEndedLine = Boolean(end);
  }
  return parts.join('');
}

export async function extractSanitizedPdfText(task: PdfTextLoadingTask): Promise<PdfImportDraft> {
  let failure: PdfImportError | undefined;
  try {
    const document = await task.promise;
    if (!Number.isInteger(document.numPages) || document.numPages < 1) throw new PdfImportError('INVALID_PDF');
    if (document.numPages > maxPdfImportPages) throw new PdfImportError('TOO_MANY_PAGES');
    const { info } = await document.getMetadata();
    // PDF.js 6.5.438 reports EncryptFilterName even for empty-password PDFs.
    // Fail closed when that reviewed metadata contract is absent or changed.
    if (!info || typeof info !== 'object' || !('EncryptFilterName' in info)) throw new PdfImportError('INVALID_PDF');
    if (info.EncryptFilterName !== null) throw new PdfImportError('ENCRYPTED');
    const pages: string[] = [];
    let rawLength = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        const text = joinPdfTextItems(content.items);
        rawLength += text.length + 1;
        if (rawLength > maxPdfRawCharacters) throw new PdfImportError('TOO_LARGE');
        pages.push(text);
      } finally {
        page.cleanup();
      }
    }
    const sanitized = sanitizeResumeText(pages.join('\n'));
    if (!sanitized.text.trim()) throw new PdfImportError('NO_TEXT');
    return pdfImportDraft.parse({
      ...sanitized,
      pages: document.numPages,
      warnings: sanitized.text.length < 80 ? ['LOW_TEXT'] : [],
    });
  } catch (error) {
    failure = error instanceof PdfImportError ? error : new PdfImportError('INVALID_PDF');
    throw failure;
  } finally {
    try {
      await task.destroy();
    } catch {
      if (!failure) throw new PdfImportError('FAILED');
    }
  }
}
