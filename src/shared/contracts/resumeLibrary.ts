import { z } from 'zod';
import { applicationInput, type Result, type Application, type ApplicationInput } from './application';
import type { ResumeFile } from './resumeFiles';
import type { LibraryFileMatch } from './libraryPdfFiles';

export const masterFields = z.object({
  title: z.string().trim().min(1, 'Enter a master resume title.').max(200),
  focus: z.string().trim().max(200),
  latex: z.string().max(60000),
  text: z.string().max(60000),
  notes: z.string().max(10000),
}).strict();
export type MasterFields = z.infer<typeof masterFields>;
export const masterFileChange = z.discriminatedUnion('action', [
  z.object({ action: z.literal('keep') }).strict(),
  z.object({ action: z.literal('clear') }).strict(),
  z.object({ action: z.literal('staged'), token: z.string().uuid() }).strict(),
]);
export const saveMasterRequest = z.object({
  operationId: z.string().uuid(),
  id: z.string().uuid(),
  revision: z.number().int().positive().nullable(),
  input: masterFields,
  file: masterFileChange,
}).strict();
export type SaveMasterRequest = z.infer<typeof saveMasterRequest>;
export const masterIdentity = z.object({ id: z.string().uuid(), revision: z.number().int().positive() }).strict();
export const removeMasterRequest = masterIdentity.extend({ mode: z.enum(['archive', 'delete']) }).strict();
export const tailoredIdentity = z.object({ applicationId: z.string().uuid(), version: z.string().uuid() }).strict();
export const recordResumeAppliedRequest = tailoredIdentity.extend({
  date: applicationInput.shape.appliedDate.refine(value => Boolean(value), 'Enter an applied date.'),
}).strict();
export const copyTailoredRequest = tailoredIdentity.extend({ id: z.string().uuid() }).strict();
export const selectMasterRequest = z.object({ applicationId: z.string().uuid(), masterId: z.string().uuid().nullable() }).strict();

export interface MasterSummary {
  id: string;
  revision: number;
  title: string;
  focus: string;
  hasLatex: boolean;
  hasText: boolean;
  archived: boolean;
  file: ResumeFile | null;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}
export interface MasterResume extends MasterSummary {
  savedOperationId: string | null;
  latex: string;
  text: string;
  notes: string;
}
export interface TailoredSummary {
  applicationId: string;
  position: string;
  company: string;
  status: ApplicationInput['status'];
  file: ResumeFile & { version: string };
}
export interface ResumeLibrarySnapshot {
  masters: MasterSummary[];
  tailored: TailoredSummary[];
}
export interface StagedMasterFile {
  token: string;
  file: ResumeFile;
  conflicts?: LibraryFileMatch[];
}
export interface ResumeLibraryApi {
  list(): Promise<Result<ResumeLibrarySnapshot>>;
  listMasters(): Promise<Result<MasterSummary[]>>;
  get(id: string): Promise<Result<MasterResume>>;
  chooseFile(): Promise<Result<StagedMasterFile | null>>;
  releaseFile(token: string): Promise<Result<null>>;
  save(request: SaveMasterRequest): Promise<Result<MasterResume>>;
  remove(request: z.infer<typeof removeMasterRequest>): Promise<Result<null>>;
  restore(request: z.infer<typeof masterIdentity>): Promise<Result<MasterResume>>;
  copyTailored(request: z.infer<typeof copyTailoredRequest>): Promise<Result<MasterResume>>;
  recordApplied(request: z.infer<typeof recordResumeAppliedRequest>): Promise<Result<Application>>;
  removeTailored(request: z.infer<typeof tailoredIdentity>): Promise<Result<null>>;
  getSelection(applicationId: string): Promise<Result<MasterResume | null>>;
  select(request: z.infer<typeof selectMasterRequest>): Promise<Result<MasterResume | null>>;
}
export function emptyMasterFields(): MasterFields {
  return { title: '', focus: '', latex: '', text: '', notes: '' };
}
