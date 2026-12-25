import { z } from 'zod';
import type { Result } from './application';
import type { ResumeFile } from './resumeFiles';
import type { MasterResume, StagedMasterFile } from './resumeLibrary';

export const libraryFileOwner = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('master'), id: z.string().uuid(), revision: z.number().int().positive() }).strict(),
  z.object({ kind: z.literal('tailored'), applicationId: z.string().uuid(), version: z.string().uuid() }).strict(),
]);
export type LibraryFileOwner = z.infer<typeof libraryFileOwner>;
export interface LibraryFileMatch {
  owner: LibraryFileOwner;
  label: string;
  archived: boolean;
  file: ResumeFile;
}
export const libraryPdfFilename = z.string().trim().min(5).max(200)
  .refine(value => !/[\\/<>:"|?*\u0000-\u001F]/u.test(value), 'Use a filename without path separators or reserved characters.')
  .refine(value => /\.pdf$/i.test(value), 'Keep the .pdf extension.')
  .refine(value => !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(value), 'Choose another filename.');
export const stagedPdfIdentity = z.object({ token: z.string().uuid() }).strict();
export const renameStagedPdfRequest = stagedPdfIdentity.extend({ name: libraryPdfFilename }).strict();
export const resolveStagedPdfRequest = stagedPdfIdentity.extend({ owner: libraryFileOwner }).strict();
export const openLibraryPdfRequest = z.union([
  libraryFileOwner,
  z.object({ kind: z.literal('staged'), token: z.string().uuid() }).strict(),
]);
export type OpenLibraryPdfRequest = z.infer<typeof openLibraryPdfRequest>;
export const commitTailoredPdfRequest = stagedPdfIdentity.extend({
  applicationId: z.string().uuid(), expectedVersion: z.string().uuid().nullable(),
}).strict();
export type LibraryFileReplacement =
  | { kind: 'master'; master: MasterResume }
  | { kind: 'tailored'; applicationId: string; file: ResumeFile & { version: string } };
export interface LibraryPdfFilesApi {
  open(request: OpenLibraryPdfRequest): Promise<Result<null>>;
  rename(request: z.infer<typeof renameStagedPdfRequest>): Promise<Result<StagedMasterFile>>;
  approve(request: z.infer<typeof resolveStagedPdfRequest>): Promise<Result<StagedMasterFile>>;
  replace(request: z.infer<typeof resolveStagedPdfRequest>): Promise<Result<LibraryFileReplacement>>;
  commitTailored(request: z.infer<typeof commitTailoredPdfRequest>): Promise<Result<ResumeFile & { version: string }>>;
}
export const libraryPdfFileChannels = {
  open: 'library-pdf:open', rename: 'library-pdf:rename', approve: 'library-pdf:approve',
  replace: 'library-pdf:replace', commitTailored: 'library-pdf:commit-tailored',
} as const;
export function libraryOwnerKey(owner: LibraryFileOwner): string {
  return owner.kind === 'master' ? 'master:' + owner.id : 'tailored:' + owner.applicationId;
}
export function sameLibraryOwner(left: LibraryFileOwner, right: LibraryFileOwner): boolean {
  return libraryOwnerKey(left) === libraryOwnerKey(right);
}
