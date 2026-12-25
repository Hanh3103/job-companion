import type { ResumeImportApi } from '../../../shared/contracts/resumeImport';

export const resumeImportClient: ResumeImportApi = {
  choosePdf: () => window.resumeImport.choosePdf(),
};
