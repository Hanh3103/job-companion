import type { CvApi } from '../../../shared/contracts/cv';

export const cvClient: CvApi = {
  getBaseCv: () => window.cv.getBaseCv(),
  saveBaseCv: (input) => window.cv.saveBaseCv(input),
  getDraft: (applicationId) => window.cv.getDraft(applicationId),
  saveDraft: (applicationId, input) => window.cv.saveDraft(applicationId, input),
  removeDraft: (applicationId) => window.cv.removeDraft(applicationId),
};