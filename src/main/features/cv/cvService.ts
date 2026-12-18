import {
  applicationId,
  baseCvInput,
  cvDraftInput,
  type BaseCv,
  type BaseCvInput,
  type CvDraft,
  type CvDraftInput,
} from '../../../shared/contracts/cv';
import { OperationError } from '../../infrastructure/ipc/operationError';
import type { ApplicationRepository } from '../applications/applicationRepository';
import type { CvRepository } from './cvRepository';

interface CvServiceOptions {
  now?: () => string;
}

export class CvService {
  private readonly now: () => string;

  constructor(
    private readonly applications: ApplicationRepository,
    private readonly repository: CvRepository,
    options: CvServiceOptions = {},
  ) {
    this.now = options.now ?? (() => new Date().toISOString());
  }

  getBaseCv(): BaseCv | null {
    return this.repository.findBaseCv();
  }

  saveBaseCv(input: BaseCvInput): BaseCv {
    const validatedInput = baseCvInput.parse(input);
    return this.repository.transaction(() => this.repository.saveBaseCv(validatedInput, this.now()));
  }

  getDraft(applicationIdValue: string): CvDraft | null {
    const validatedId = applicationId.parse(applicationIdValue);
    this.requireApplication(validatedId);
    return this.repository.findDraft(validatedId);
  }

  saveDraft(applicationIdValue: string, input: CvDraftInput): CvDraft {
    const validatedId = applicationId.parse(applicationIdValue);
    const validatedInput = cvDraftInput.parse(input);
    return this.repository.transaction(() => {
      this.requireApplication(validatedId);
      return this.repository.saveDraft(validatedId, validatedInput, this.now());
    });
  }

  removeDraft(applicationIdValue: string): null {
    const validatedId = applicationId.parse(applicationIdValue);
    return this.repository.transaction(() => {
      this.requireApplication(validatedId);
      if (!this.repository.removeDraft(validatedId)) {
        throw new OperationError('NOT_FOUND', 'This CV draft no longer exists.');
      }
      return null;
    });
  }

  private requireApplication(id: string): void {
    if (!this.applications.findById(id)) {
      throw new OperationError('NOT_FOUND', 'This application no longer exists.');
    }
  }
}