import { ipcMain } from 'electron';
import { z } from 'zod';
import {
  operationRequest, settingsActivateRequest, settingsProbeRequest, settingsSaveRequest,
  type AiResult,
} from '../../../shared/contracts/aiSettings';
import { aiSettingsChannels } from '../../../shared/contracts/aiSettingsChannels';
import type { SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { AiSettingsError } from './aiSettingsError';
import type { AiSettingsService } from './aiSettingsService';

export function registerAiSettingsHandlers(service: AiSettingsService, trusted: SenderValidator): () => void {
  function register<TInput, TOutput>(
    channel: string, schema: z.ZodType<TInput>, action: (input: TInput) => Promise<TOutput> | TOutput,
  ): void {
    ipcMain.handle(channel, async (event, payload: unknown): Promise<AiResult<TOutput>> => {
      if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
      try {
        if (payload !== undefined && JSON.stringify(payload).length > 262144) {
          throw new AiSettingsError('VALIDATION', 'The settings request is too large.');
        }
        return { ok: true, data: await action(schema.parse(payload)) };
      } catch (error) {
        if (error instanceof z.ZodError) return { ok: false, code: 'VALIDATION', message: 'Review the settings fields. Invalid or unknown values were rejected.' };
        if (error instanceof AiSettingsError) return { ok: false, code: error.code, message: error.message };
        return { ok: false, code: 'STORAGE', message: 'The operation could not be confirmed. Your draft is retained; reload before retrying an uncertain save.' };
      }
    });
  }
  register(aiSettingsChannels.read, z.undefined(), () => service.read());
  register(aiSettingsChannels.save, settingsSaveRequest, request => service.save(request));
  register(aiSettingsChannels.activate, settingsActivateRequest, request => service.activate(request.expectedRevision, request.configurationId));
  register(aiSettingsChannels.test, settingsProbeRequest, request => service.probe(request, false));
  register(aiSettingsChannels.discover, settingsProbeRequest, request => service.probe(request, true));
  register(aiSettingsChannels.cancel, operationRequest, request => service.cancel(request.operationId));
  return () => {
    service.dispose();
    for (const channel of Object.values(aiSettingsChannels)) ipcMain.removeHandler(channel);
  };
}
