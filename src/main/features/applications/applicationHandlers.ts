import {
  applicationId, applicationInput, statusFilter, updateApplicationRequest,
} from '../../../shared/contracts/application';
import { applicationChannels } from '../../../shared/contracts/applicationChannels';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import type { ApplicationService } from './applicationService';

export function registerApplicationHandlers(
  service: ApplicationService,
  isTrustedSender: SenderValidator,
): () => void {
  const disposers = [
    registerTrustedHandler(applicationChannels.list, statusFilter, isTrustedSender, (filter) => service.list(filter)),
    registerTrustedHandler(applicationChannels.create, applicationInput, isTrustedSender, (input) => service.create(input)),
    registerTrustedHandler(applicationChannels.update, updateApplicationRequest, isTrustedSender, (request) => {
      return service.update(request.id, request.input);
    }),
    registerTrustedHandler(applicationChannels.remove, applicationId, isTrustedSender, (id) => service.remove(id)),
  ];
  return () => { for (const dispose of disposers) dispose(); };
}
