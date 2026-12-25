import type { LibraryPdfFilesApi } from '../../../shared/contracts/libraryPdfFiles';

export const libraryPdfFilesClient: LibraryPdfFilesApi = {
  open: input => window.libraryPdfFiles.open(input),
  rename: input => window.libraryPdfFiles.rename(input),
  approve: input => window.libraryPdfFiles.approve(input),
  replace: input => window.libraryPdfFiles.replace(input),
  commitTailored: input => window.libraryPdfFiles.commitTailored(input),
};
