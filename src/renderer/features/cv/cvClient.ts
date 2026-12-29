import type { CvApi } from '../../../shared/contracts/cv';

export const cvClient: CvApi = {
  getDraft: (applicationId) => window.cv.getDraft(applicationId),
  saveDraft: (applicationId, input) => window.cv.saveDraft(applicationId, input),
  removeDraft: (applicationId) => window.cv.removeDraft(applicationId),
};
