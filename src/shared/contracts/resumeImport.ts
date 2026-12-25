import { z } from 'zod';
import type { Result } from './application';

export const maxPdfImportBytes = 8 * 1024 * 1024;
export const maxPdfImportPages = 50;
export const maxPdfRawCharacters = 250000;
export const maxReviewedResumeCharacters = 60000;
export const pdfImportTimeoutMilliseconds = 15000;
export const resumeImportChannel = 'resume-import:choose-pdf';
export const pdfImportRequest = z.undefined();

const redactionCount = z.number().int().min(0).max(maxPdfRawCharacters);
export const pdfImportDraft = z.object({
  text: z.string().min(1).max(maxReviewedResumeCharacters),
  pages: z.number().int().min(1).max(maxPdfImportPages),
  redactions: z.object({
    email: redactionCount,
    phone: redactionCount,
    url: redactionCount,
    address: redactionCount,
    id: redactionCount,
  }).strict(),
  warnings: z.array(z.literal('LOW_TEXT')).max(1),
}).strict();
export type PdfImportDraft = z.infer<typeof pdfImportDraft>;
export type RedactionCounts = PdfImportDraft['redactions'];
export const pdfImportFailureReason = z.enum([
  'INVALID_PDF', 'ENCRYPTED', 'NO_TEXT', 'TOO_LARGE',
  'TOO_MANY_PAGES', 'TIMEOUT', 'FAILED',
]);
export type PdfImportFailureReason = z.infer<typeof pdfImportFailureReason>;
export const pdfImportWorkerResponse = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), data: pdfImportDraft }).strict(),
  z.object({ ok: z.literal(false), reason: pdfImportFailureReason }).strict(),
]);
export interface ResumeImportApi {
  choosePdf(): Promise<Result<PdfImportDraft | null>>;
}

export const pdfImportMessages: Record<PdfImportFailureReason, string> = {
  INVALID_PDF: 'This PDF could not be read. Choose a valid PDF with selectable text.',
  ENCRYPTED: 'Encrypted or password-protected PDFs are not supported. Choose an unencrypted PDF.',
  NO_TEXT: 'No selectable text was found. Scanned or image-only PDFs need manually copied text; OCR is not included.',
  TOO_LARGE: 'The PDF exceeds the import limits (8 MiB, 250,000 extracted characters, or 60,000 sanitized characters). Use a smaller PDF or paste a shorter reviewed version. Nothing was truncated or saved.',
  TOO_MANY_PAGES: 'Choose a resume PDF with no more than 50 pages.',
  TIMEOUT: 'PDF import exceeded its time limit. Try a smaller PDF or paste reviewed text manually.',
  FAILED: 'PDF import failed. Your existing text and saved resume are unchanged. Retry or paste reviewed text manually.',
};
