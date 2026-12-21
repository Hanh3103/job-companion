import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import { applicationId } from '../../../shared/contracts/application';
import { resumeProgressInput } from '../../../shared/contracts/resumeProgress';
import { resumeProgressChannels } from '../../../shared/contracts/resumeProgressChannels';
import { registerTrustedHandler, type SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { getResumeProgress, saveResumeProgress } from './resumeProgressStorage';

export function registerResumeProgressHandlers(
  db: DatabaseSync,
  trusted: SenderValidator,
): () => void {
  const saveRequest = z.object({
    applicationId,
    input: resumeProgressInput,
  }).strict();
  const disposers = [
    registerTrustedHandler(
      resumeProgressChannels.get,
      applicationId,
      trusted,
      (id) => getResumeProgress(db, id),
    ),
    registerTrustedHandler(
      resumeProgressChannels.save,
      saveRequest,
      trusted,
      (value) => saveResumeProgress(db, value.applicationId, value.input),
    ),
  ];

  return () => {
    for (const dispose of disposers) dispose();
  };
}
