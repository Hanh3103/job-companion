import { z } from 'zod';
import type { Result } from './application';

export const duplicateEvidence = z.enum(['pdf', 'text']);
export type DuplicateEvidence = z.infer<typeof duplicateEvidence>;

export const duplicateMasterFile = z.object({
  name: z.string(),
  size: z.number().int().nonnegative(),
  updatedAt: z.string(),
}).strict();
export type DuplicateMasterFile = z.infer<typeof duplicateMasterFile>;

export const duplicateMasterSummary = z.object({
  id: z.string().uuid(),
  revision: z.number().int().positive(),
  title: z.string(),
  archived: z.boolean(),
  updatedAt: z.string(),
  hasText: z.boolean(),
  hasLatex: z.boolean(),
  hasNotes: z.boolean(),
  /* Opaque equality classes local to one duplicate group; never raw content or hashes. */
  textClass: z.number().int().nonnegative(),
  notesClass: z.number().int().nonnegative(),
  latexClass: z.number().int().nonnegative(),
  file: duplicateMasterFile.nullable(),
  usageCount: z.number().int().nonnegative(),
}).strict();
export type DuplicateMasterSummary = z.infer<typeof duplicateMasterSummary>;

export const duplicateGroup = z.object({
  evidence: z.array(duplicateEvidence).min(1).max(2),
  masters: z.array(duplicateMasterSummary).min(2),
}).strict();
export type DuplicateGroup = z.infer<typeof duplicateGroup>;

export const duplicateScanResult = z.object({
  groups: z.array(duplicateGroup),
}).strict();
export type DuplicateScanResult = z.infer<typeof duplicateScanResult>;

export const duplicateMasterIdentity = z.object({
  id: z.string().uuid(),
  revision: z.number().int().positive(),
}).strict();
export type DuplicateMasterIdentity = z.infer<typeof duplicateMasterIdentity>;

export const duplicateGroupSelection = z.object({
  members: z.array(duplicateMasterIdentity).min(2).max(1000),
  retainedId: z.string().uuid(),
}).strict().superRefine((selection, context) => {
  const ids = new Set<string>();
  for (const member of selection.members) {
    if (ids.has(member.id)) {
      context.addIssue({ code: 'custom', path: ['members'], message: 'Duplicate masters must be unique.' });
      return;
    }
    ids.add(member.id);
  }
  if (!ids.has(selection.retainedId)) {
    context.addIssue({ code: 'custom', path: ['retainedId'], message: 'The retained master must belong to the group.' });
  }
});
export type DuplicateGroupSelection = z.infer<typeof duplicateGroupSelection>;

export const duplicateCleanupRequest = z.object({
  groups: z.array(duplicateGroupSelection).min(1).max(100),
}).strict().superRefine((request, context) => {
  const seen = new Set<string>();
  for (let index = 0; index < request.groups.length; index += 1) {
    const group = request.groups[index];
    if (!group) continue;
    for (const member of group.members) {
      if (seen.has(member.id)) {
        context.addIssue({ code: 'custom', path: ['groups', index, 'members'], message: 'A master cannot appear in more than one selected group.' });
        return;
      }
      seen.add(member.id);
    }
  }
});
export type DuplicateCleanupRequest = z.infer<typeof duplicateCleanupRequest>;

export const duplicateCleanupResult = z.object({
  deletedCount: z.number().int().nonnegative(),
  retainedCount: z.number().int().nonnegative(),
}).strict();
export type DuplicateCleanupResult = z.infer<typeof duplicateCleanupResult>;

export const resumeDuplicatesChannels = {
  scan: 'resume-duplicates:scan',
  deleteUnused: 'resume-duplicates:delete-unused',
} as const;

export interface ResumeDuplicatesApi {
  scan(): Promise<Result<DuplicateScanResult>>;
  deleteUnused(request: DuplicateCleanupRequest): Promise<Result<DuplicateCleanupResult>>;
}
