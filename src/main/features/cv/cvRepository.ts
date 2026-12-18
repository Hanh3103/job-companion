import type { BaseCv, BaseCvInput, CvDraft, CvDraftInput } from '../../../shared/contracts/cv';

export interface CvRepository {
  transaction<T>(operation: () => T): T;
  findBaseCv(): BaseCv | null;
  saveBaseCv(input: BaseCvInput, updatedAt: string): BaseCv;
  findDraft(applicationId: string): CvDraft | null;
  saveDraft(applicationId: string, input: CvDraftInput, now: string): CvDraft;
  removeDraft(applicationId: string): boolean;
}