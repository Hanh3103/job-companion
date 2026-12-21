import { z } from 'zod';
import type { Result } from './application';

export const resumeFileTarget = z.discriminatedUnion('slot', [
  z.object({ slot: z.literal('master') }).strict(),
  z.object({ slot: z.literal('tailored'), applicationId: z.string().uuid() }).strict(),
]);

export type ResumeFileTarget = z.infer<typeof resumeFileTarget>;

export interface ResumeFile {
  name: string;
  size: number;
  updatedAt: string;
}

export interface ResumeFilesApi {
  get(target: ResumeFileTarget): Promise<Result<ResumeFile | null>>;
  choose(target: ResumeFileTarget): Promise<Result<{ cancelled: boolean; file: ResumeFile | null }>>;
}

export const resumeFileChannels = {
  get: 'resume-files:get',
  choose: 'resume-files:choose',
} as const;

export const maxResumeFileBytes = 8 * 1024 * 1024;
