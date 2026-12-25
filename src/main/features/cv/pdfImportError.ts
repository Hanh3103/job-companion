import type { PdfImportFailureReason } from '../../../shared/contracts/resumeImport';

export class PdfImportError extends Error {
  constructor(readonly reason: PdfImportFailureReason) {
    // Never carry parser exceptions, file paths, or document text into errors.
    super(reason);
    this.name = 'PdfImportError';
  }
}
