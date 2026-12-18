import { z } from 'zod';
import { type Result } from './application';

export const baseCvInput = z.object({
  content: z.string().max(60000),
  notes: z.string().max(10000),
}).strict();

export const cvDraftInput = z.object({
  title: z.string().trim().min(1, 'Enter a draft title.').max(200),
  targetRole: z.string().trim().max(200),
  language: z.enum(['Vietnamese', 'English', 'Japanese', 'Other']),
  content: z.string().max(60000).refine((value) => value.trim().length > 0, 'CV draft content is required.'),
  notes: z.string().max(10000),
}).strict();

export const applicationId = z.string().uuid();

export type BaseCvInput = z.infer<typeof baseCvInput>;
export type BaseCv = BaseCvInput & { updatedAt: string };
export type CvDraftInput = z.infer<typeof cvDraftInput>;
export type CvDraft = CvDraftInput & {
  applicationId: string;
  createdAt: string;
  updatedAt: string;
};

export interface CvApi {
  getBaseCv(): Promise<Result<BaseCv | null>>;
  saveBaseCv(input: BaseCvInput): Promise<Result<BaseCv>>;
  getDraft(applicationId: string): Promise<Result<CvDraft | null>>;
  saveDraft(applicationId: string, input: CvDraftInput): Promise<Result<CvDraft>>;
  removeDraft(applicationId: string): Promise<Result<null>>;
}

export function emptyBaseCv(): BaseCvInput {
  return {
    content: '',
    notes: '',
  };
}

export function emptyCvDraft(overrides: Partial<CvDraftInput> = {}): CvDraftInput {
  return {
    title: '',
    targetRole: '',
    language: 'English',
    content: '',
    notes: '',
    ...overrides,
  };
}