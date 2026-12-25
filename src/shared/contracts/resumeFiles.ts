import { z } from 'zod';
import type { Result } from './application';
import type { StagedMasterFile } from './resumeLibrary';
export const resumeFileTarget = z.discriminatedUnion('slot', [
  z.object({ slot: z.literal('master') }).strict(),
  z.object({ slot: z.literal('tailored'), applicationId: z.string().uuid() }).strict(),
]);
export const chooseResumeFileRequest = z.object({
  target: resumeFileTarget,
  expectedVersion: z.string().uuid().nullable(),
}).strict();
export type ResumeFileTarget = z.infer<typeof resumeFileTarget>;
export interface ResumeFile { name: string; size: number; updatedAt: string; version?: string }
export interface ResumeFilesApi {
  get(target: ResumeFileTarget): Promise<Result<ResumeFile | null>>;
  choose(target: ResumeFileTarget, expectedVersion: string | null): Promise<Result<{ cancelled: boolean; file: ResumeFile | null; pending?: StagedMasterFile }>>;
}
export const resumeFileChannels = { get: 'resume-files:get', choose: 'resume-files:choose' } as const;
export const maxResumeFileBytes = 8 * 1024 * 1024;
