import type { ResumeDuplicatesApi } from '../../../shared/contracts/resumeDuplicates';

export const resumeDuplicatesClient: ResumeDuplicatesApi = {
  scan: () => window.resumeDuplicates.scan(),
  deleteUnused: request => window.resumeDuplicates.deleteUnused(request),
};
