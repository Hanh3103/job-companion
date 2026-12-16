import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import type { Result } from '../../../shared/contracts/application';
import { OperationError } from './operationError';

export type SenderValidator = (event: IpcMainInvokeEvent) => boolean;

export function registerTrustedHandler<TInput, TOutput>(
  channel: string,
  schema: z.ZodType<TInput>,
  isTrustedSender: SenderValidator,
  handleRequest: (input: TInput) => TOutput,
): () => void {
  ipcMain.handle(channel, (event, payload: unknown): Result<TOutput> => {
    if (!isTrustedSender(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
    try {
      return { ok: true, data: handleRequest(schema.parse(payload)) };
    } catch (error) {
      if (error instanceof z.ZodError) {
        return { ok: false, code: 'VALIDATION', message: 'Some values are invalid. Review the form.' };
      }
      if (error instanceof OperationError) return { ok: false, code: error.code, message: error.message };
      return {
        ok: false, code: 'STORAGE',
        message: 'Local storage operation failed. Your edits are retained. Retry or cancel.',
      };
    }
  });
  return () => ipcMain.removeHandler(channel);
}
