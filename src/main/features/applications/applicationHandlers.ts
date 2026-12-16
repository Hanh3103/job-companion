import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import {
  applicationId,
  applicationInput,
  statusFilter,
  updateApplicationRequest,
  type Result,
} from '../../../shared/contracts/application';
import { applicationChannels } from '../../../shared/contracts/applicationChannels';
import { ApplicationNotFoundError, type ApplicationService } from './applicationService';

type SenderValidator = (event: IpcMainInvokeEvent) => boolean;

function mapFailure(error: unknown): Result<never> {
  if (error instanceof z.ZodError) {
    return { ok: false, code: 'VALIDATION', message: 'Some values are invalid. Review the form.' };
  }
  if (error instanceof ApplicationNotFoundError) {
    return { ok: false, code: 'NOT_FOUND', message: error.message };
  }
  return {
    ok: false,
    code: 'STORAGE',
    message: 'Local storage operation failed. Your edits are retained. Retry or cancel.',
  };
}

function registerHandler<TInput, TOutput>(
  channel: string,
  schema: z.ZodType<TInput>,
  isTrustedSender: SenderValidator,
  handleRequest: (input: TInput) => TOutput,
): void {
  ipcMain.handle(channel, (event, payload: unknown): Result<TOutput> => {
    if (!isTrustedSender(event)) {
      return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    }

    try {
      return { ok: true, data: handleRequest(schema.parse(payload)) };
    } catch (error) {
      return mapFailure(error);
    }
  });
}

export function registerApplicationHandlers(
  service: ApplicationService,
  isTrustedSender: SenderValidator,
): () => void {
  registerHandler(applicationChannels.list, statusFilter, isTrustedSender, (filter) => service.list(filter));
  registerHandler(applicationChannels.create, applicationInput, isTrustedSender, (input) => service.create(input));
  registerHandler(applicationChannels.update, updateApplicationRequest, isTrustedSender, (request) => {
    return service.update(request.id, request.input);
  });
  registerHandler(applicationChannels.remove, applicationId, isTrustedSender, (id) => service.remove(id));

  return () => {
    for (const channel of Object.values(applicationChannels)) {
      ipcMain.removeHandler(channel);
    }
  };
}
