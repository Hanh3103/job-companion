import { z } from 'zod';
import {
  applicationId,
  cvDraftInput,
} from '../../../shared/contracts/cv';
import { cvChannels } from '../../../shared/contracts/cvChannels';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import type { CvService } from './cvService';

export function registerCvHandlers(service: CvService, trusted: SenderValidator): () => void {
  const saveDraftRequest = z.object({ applicationId, input: cvDraftInput }).strict();
  const disposers = [
    registerTrustedHandler(cvChannels.getDraft, applicationId, trusted, (id) => service.getDraft(id)),
    registerTrustedHandler(cvChannels.saveDraft, saveDraftRequest, trusted, (request) => {
      return service.saveDraft(request.applicationId, request.input);
    }),
    registerTrustedHandler(cvChannels.removeDraft, applicationId, trusted, (id) => service.removeDraft(id)),
  ];
  return () => { for (const dispose of disposers) dispose(); };
}
