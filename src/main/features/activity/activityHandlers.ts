import { z } from 'zod';
import { applicationId } from '../../../shared/contracts/application';
import { entryInput, interviewInput, interviewFields } from '../../../shared/contracts/activity';
import { activityChannels } from '../../../shared/contracts/activityChannels';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import type { ActivityService } from './activityService';

export function registerActivityHandlers(service: ActivityService, trusted: SenderValidator): () => void {
  const interviewCreate = z.object({ applicationId, input: interviewInput }).strict();
  const interviewUpdate = z.object({ applicationId, id: applicationId, input: interviewFields }).strict();
  const entryCreate = z.object({ applicationId, input: entryInput }).strict();
  const entryUpdate = z.object({ applicationId, id: applicationId, input: entryInput }).strict();
  const entryRemove = z.object({ applicationId, id: applicationId }).strict();
  const disposers = [
    registerTrustedHandler(activityChannels.dashboard, z.undefined(), trusted, () => service.dashboard()),
    registerTrustedHandler(activityChannels.forApplication, applicationId, trusted, (id) => service.forApplication(id)),
    registerTrustedHandler(activityChannels.createInterview, interviewCreate, trusted, (request) => {
      return service.createInterview(request.applicationId, request.input);
    }),
    registerTrustedHandler(activityChannels.updateInterview, interviewUpdate, trusted, (request) => {
      return service.updateInterview(request.applicationId, request.id, request.input);
    }),
    registerTrustedHandler(activityChannels.createEntry, entryCreate, trusted, (request) => {
      return service.createEntry(request.applicationId, request.input);
    }),
    registerTrustedHandler(activityChannels.updateEntry, entryUpdate, trusted, (request) => {
      return service.updateEntry(request.applicationId, request.id, request.input);
    }),
    registerTrustedHandler(activityChannels.removeEntry, entryRemove, trusted, (request) => {
      return service.removeEntry(request.applicationId, request.id);
    }),
  ];
  return () => { for (const dispose of disposers) dispose(); };
}
