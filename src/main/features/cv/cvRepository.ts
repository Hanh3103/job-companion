import type { CvDraft, CvDraftInput } from '../../../shared/contracts/cv';

export interface CvRepository {
  transaction<T>(operation: () => T): T;
  findDraft(applicationId: string): CvDraft | null;
  saveDraft(applicationId: string, input: CvDraftInput, now: string): CvDraft;
  removeDraft(applicationId: string): boolean;
}
