export class OperationError extends Error {
  constructor(readonly code: 'VALIDATION' | 'NOT_FOUND', message: string) {
    super(message);
    this.name = 'OperationError';
  }
}
