import { z } from 'zod';
import type { Result } from './application';
export const resumeStatusOptions = {
  master: ['Not selected', 'Selected', 'Passed', 'Failed'],
  fit: ['Not started', 'Assessed', 'Passed', 'Failed'],
  tailored: ['Not started', 'In progress', 'Uploaded', 'Passed', 'Failed'],
  apply: ['Not applied', 'Applied', 'Passed', 'Failed'],
} as const;
// Explicit tracking statuses are stored; a successful AI fit assessment also sets fit to Assessed.
// Unset steps follow real workflow facts.
export const resumeProgressInput = z.object({
  master: z.enum(resumeStatusOptions.master).nullable().optional(),
  fit: z.enum(resumeStatusOptions.fit).nullable().optional(),
  tailored: z.enum(resumeStatusOptions.tailored).nullable().optional(),
  apply: z.enum(resumeStatusOptions.apply).nullable().optional(),
}).strict();
export type ResumeProgress = z.infer<typeof resumeProgressInput>;
export type ResumeStep = keyof ResumeProgress;
export interface ResumeProgressApi {
  get(applicationId: string): Promise<Result<ResumeProgress>>;
  save(applicationId: string, input: ResumeProgress): Promise<Result<ResumeProgress>>;
}
