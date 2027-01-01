import { ipcMain } from 'electron';
import { z } from 'zod';
import {
  fitAssessmentRequest,
  tailorResumeRequest,
  type FitAssessmentRequest,
  type FitAssessmentResponse,
  type TailorResumeRequest,
  type TailorResumeResponse,
} from '../../../shared/contracts/resumeAi';
import type { AiResult } from '../../../shared/contracts/aiSettings';
import { resumeAiChannels } from '../../../shared/contracts/resumeAiChannels';
import type { SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { AiSettingsError } from '../ai/aiSettingsError';
import type { ResumeAiService } from './resumeAiService';

const maximumPayloadCharacters = 512_000;

export function registerResumeAiHandlers(service: ResumeAiService, trusted: SenderValidator): () => void {
  function register<TInput, TOutput>(
    channel: string,
    schema: z.ZodType<TInput>,
    action: (input: TInput) => Promise<TOutput> | TOutput,
  ): void {
    ipcMain.handle(channel, async (event, payload: unknown): Promise<AiResult<TOutput>> => {
      if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
      try {
        if (payload !== undefined && JSON.stringify(payload).length > maximumPayloadCharacters) {
          throw new AiSettingsError(
            'VALIDATION',
            'The AI request is too large. Reduce the resume or job text and try again.',
          );
        }
        return { ok: true, data: await action(schema.parse(payload)) };
      } catch (error) {
        if (error instanceof z.ZodError) {
          return {
            ok: false,
            code: 'VALIDATION',
            message: error.issues[0]?.message ?? 'Some AI request values are invalid.',
          };
        }
        if (error instanceof AiSettingsError) {
          return { ok: false, code: error.code, message: error.message };
        }
        return {
          ok: false,
          code: 'STORAGE',
          message: 'The AI operation could not be confirmed. Saved data was not modified.',
        };
      }
    });
  }

  register(resumeAiChannels.tailorResume, tailorResumeRequest, (request: TailorResumeRequest) =>
    service.tailorResume(request));
  register(resumeAiChannels.assessFit, fitAssessmentRequest, (request: FitAssessmentRequest) =>
    service.assessFit(request));
  register(resumeAiChannels.cancel, z.undefined(), () => service.cancel());

  return () => {
    for (const channel of Object.values(resumeAiChannels)) ipcMain.removeHandler(channel);
  };
}

export type { FitAssessmentResponse, TailorResumeResponse };
