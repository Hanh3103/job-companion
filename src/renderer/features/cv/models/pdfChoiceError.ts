/** Only sanitized operation-result messages belong here, never raw exceptions or paths. */
export class PdfChoiceError extends Error {
  constructor(message: string, readonly retryable: boolean) { super(message); this.name = 'PdfChoiceError'; }
}
