import type { ResumeLibraryApi } from '../../../shared/contracts/resumeLibrary';

export const resumeLibraryClient: ResumeLibraryApi = {
  list: () => window.resumeLibrary.list(),
  listMasters: () => window.resumeLibrary.listMasters(),
  get: id => window.resumeLibrary.get(id),
  chooseFile: () => window.resumeLibrary.chooseFile(),
  releaseFile: token => window.resumeLibrary.releaseFile(token),
  save: input => window.resumeLibrary.save(input),
  remove: input => window.resumeLibrary.remove(input),
  restore: input => window.resumeLibrary.restore(input),
  copyTailored: input => window.resumeLibrary.copyTailored(input),
  removeTailored: input => window.resumeLibrary.removeTailored(input),
  recordApplied: input => window.resumeLibrary.recordApplied(input),
  getSelection: applicationId => window.resumeLibrary.getSelection(applicationId),
  select: input => window.resumeLibrary.select(input),
};
