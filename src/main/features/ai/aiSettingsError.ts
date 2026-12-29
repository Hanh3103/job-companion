import type { AiErrorCode } from '../../../shared/contracts/aiSettings';

export class AiSettingsError extends Error {
  constructor(readonly code: AiErrorCode, message: string) {
    super(message);
    this.name = 'AiSettingsError';
  }
}
