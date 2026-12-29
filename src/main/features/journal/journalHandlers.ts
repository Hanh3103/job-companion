import { ipcMain } from 'electron';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  journalChannels, recordRequestSchema, listRequestSchema, saveDaySchema, saveWeekSchema,
  saveReviewSchema, deleteDaySchema, positionPreviewSchema, positionConfirmSchema,
  exportPreviewSchema, exportConfirmSchema, type JournalResult,
} from '../../../shared/contracts/journal';
import { isJournalDate, journalMonday } from '../../../shared/contracts/journalCalendar';
import type { SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { JournalError, JournalRepository } from './journalRepository';
import { JournalService } from './journalService';
import { JournalPdf } from './journalPdf';

export function registerJournalHandlers(database: DatabaseSync, trusted: SenderValidator): () => void {
  const repository = new JournalRepository(database);
  const service = new JournalService(repository);
  const pdf = new JournalPdf(repository);
  const disposers: (() => void)[] = [];
  function register<Input, Output>(channel: string, schema: z.ZodType<Input>, action: (input: Input) => Output | Promise<Output>): void {
    ipcMain.handle(channel, async (event, payload: unknown): Promise<JournalResult<Output>> => {
      if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
      try {
        return { ok: true, data: await action(schema.parse(payload)) };
      } catch (error) {
        if (error instanceof z.ZodError) return { ok: false, code: 'VALIDATION', message: error.issues.map(issue => issue.message).join(' ') };
        if (error instanceof JournalError) return { ok: false, code: error.code, message: error.message };
        return { ok: false, code: 'STORAGE', message: 'The local operation could not finish. Your edits are retained. Reconcile the operation before continuing.' };
      }
    });
    disposers.push(() => ipcMain.removeHandler(channel));
  }
  register(journalChannels.get, recordRequestSchema, request => {
    if (request.kind === 'review') z.string().uuid().parse(request.key);
    else if (!isJournalDate(request.key) || (request.kind === 'week' && journalMonday(request.key) !== request.key)) throw new JournalError('VALIDATION', 'Select a valid journal date.');
    return repository.get(request.kind, request.key);
  });
  register(journalChannels.list, listRequestSchema, request => repository.list(request.kind, request.before, request.offset));
  register(journalChannels.saveDay, saveDaySchema, request => service.saveDay(request));
  register(journalChannels.saveWeek, saveWeekSchema, request => service.saveWeek(request));
  register(journalChannels.saveReview, saveReviewSchema, request => service.saveReview(request));
  register(journalChannels.deleteDay, deleteDaySchema, request => service.deleteDay(request));
  register(journalChannels.positions, z.undefined(), () => repository.positions());
  register(journalChannels.previewPosition, positionPreviewSchema, request => service.previewPosition(request));
  register(journalChannels.confirmPosition, positionConfirmSchema, request => service.confirmPosition(request));
  register(journalChannels.previewPdf, exportPreviewSchema, request => pdf.preview(request));
  register(journalChannels.exportPdf, exportConfirmSchema, request => pdf.export(request.token));
  return () => { for (const dispose of disposers) dispose(); };
}
