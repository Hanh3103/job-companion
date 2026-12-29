import { journalSources } from './journalSources';
import { ipcMain } from 'electron';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  journalChannels, recordRequestSchema, listRequestSchema, saveDaySchema, saveWeekSchema,
  saveReviewSchema, deleteDaySchema, positionPreviewSchema, positionConfirmSchema, positionUpdateSchema,
  operationRequestSchema, sourceRequestSchema, type JournalResult,
} from '../../../shared/contracts/journal';
import { isCivilDate, journalMonday } from '../../../shared/contracts/journalCalendar';
import type { SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { JournalError, JournalWriteError, JournalRepository } from './journalRepository';
import { JournalService } from './journalService';

export function registerJournalHandlers(database: DatabaseSync, trusted: SenderValidator): () => void {
  const repository = new JournalRepository(database);
  const service = new JournalService(repository);
  const disposers: (() => void)[] = [];
  function register<Input, Output>(channel: string, schema: z.ZodType<Input>, action: (input: Input) => Output | Promise<Output>, write = false): void {
    ipcMain.handle(channel, async (event, payload: unknown): Promise<JournalResult<Output>> => {
      if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
      const parsed = schema.safeParse(payload);
      if (!parsed.success) return { ok: false, code: 'VALIDATION', message: parsed.error.issues.map(issue => issue.message).join(' ') };
      try {
        return { ok: true, data: await action(parsed.data) };
      } catch (error) {
        if (error instanceof JournalError || error instanceof JournalWriteError) return { ok: false, code: error.code, message: error.message };
        return write
          ? { ok: false, code: 'UNKNOWN', message: 'The write outcome is unknown. Reconcile the operation before continuing.' }
          : { ok: false, code: 'READ_FAILED', message: 'Could not read the selected saved data. Your records and held edits are retained. Retry or cancel.' };
      }
    });
    disposers.push(() => ipcMain.removeHandler(channel));
  }
  register(journalChannels.get, recordRequestSchema, request => {
    if (request.kind === 'review') z.string().uuid().parse(request.key);
    else if (!isCivilDate(request.key) || (request.kind === 'week' && journalMonday(request.key) !== request.key)) throw new JournalError('VALIDATION', 'Select a valid journal date.');
    return repository.get(request.kind, request.key);
  });
  register(journalChannels.list, listRequestSchema, request => repository.list(request));
  register(journalChannels.saveDay, saveDaySchema, request => repository.canonical(service.saveDay(request)), true);
  register(journalChannels.saveWeek, saveWeekSchema, request => repository.canonical(service.saveWeek(request)), true);
  register(journalChannels.saveReview, saveReviewSchema, request => repository.canonical(service.saveReview(request)), true);
  register(journalChannels.deleteDay, deleteDaySchema, request => repository.canonical(service.deleteDay(request)), true);
  register(journalChannels.positions, z.undefined(), () => repository.positions());
  register(journalChannels.operation, operationRequestSchema, request => repository.operation(request.operationId));
  register(journalChannels.sources, sourceRequestSchema, request => journalSources(repository, request));
  register(journalChannels.previewPosition, positionPreviewSchema, request => service.previewPosition(request));
  register(journalChannels.confirmPosition, positionConfirmSchema, request => repository.canonical(service.confirmPosition(request)), true);
  register(journalChannels.updatePosition, positionUpdateSchema, request => repository.canonical(service.updatePosition(request)), true);
  return () => { for (const dispose of disposers) dispose(); };
}
