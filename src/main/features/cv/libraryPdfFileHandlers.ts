import { ipcMain, type IpcMainInvokeEvent } from 'electron';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { libraryPdfFileChannels as channels, renameStagedPdfRequest, resolveStagedPdfRequest,
  openLibraryPdfRequest, commitTailoredPdfRequest } from '../../../shared/contracts/libraryPdfFiles';
import { OperationError } from '../../infrastructure/ipc/operationError';
import type { SenderValidator } from '../../infrastructure/ipc/registerTrustedHandler';
import { LibraryPdfStages } from './libraryPdfStages';
import { LibraryPdfViewer } from './libraryPdfViewer';
import { readLibraryPdf, replaceLibraryPdf } from './libraryPdfRepository';
import { saveResumeFile } from './resumeFileStorage';

export function registerLibraryPdfFileHandlers(database: DatabaseSync, trusted: SenderValidator, stages: LibraryPdfStages, viewer: LibraryPdfViewer): () => void {
  function register<T>(channel: string, schema: z.ZodType<T>, action: (input: T, event: IpcMainInvokeEvent) => unknown): void {
    ipcMain.handle(channel, async (event, payload: unknown) => {
      if (!trusted(event)) return { ok: false, code: 'DENIED', message: 'Request not allowed.' };
      try {
        const input = schema.parse(payload);
        return { ok: true, data: await action(input, event) };
      } catch (error) {
        if (error instanceof OperationError) return { ok: false, code: error.code, message: error.message };
        if (error instanceof z.ZodError) return { ok: false, code: 'VALIDATION', message: 'Use a PDF filename without folders or reserved characters, and keep the .pdf extension.' };
        return { ok: false, code: 'STORAGE', message: 'The PDF operation could not finish. Keep this dialog open and retry. No resume text or application links were changed.' };
      }
    });
  }
  register(channels.rename, renameStagedPdfRequest, (input, event) => {
    const stage = stages.get(input.token, event.sender.id);
    stage.name = input.name;
    stage.approval = undefined;
    return stages.describe(database, stage);
  });
  register(channels.approve, resolveStagedPdfRequest, (input, event) => stages.approve(database, stages.get(input.token, event.sender.id), input.owner));
  register(channels.replace, resolveStagedPdfRequest, (input, event) => {
    const stage = stages.get(input.token, event.sender.id, true);
    if (stage.receipt) {
      if (stage.receipt.operation !== 'replace' || stage.receipt.request !== JSON.stringify(input)) throw new OperationError('VALIDATION', 'This PDF choice already completed a different operation.');
      return stage.receipt.result;
    }
    if (stage.destination && input.owner.kind === 'tailored' && input.owner.applicationId === stage.destination.applicationId
      && input.owner.version !== stage.destination.expectedVersion) {
      throw new OperationError('VALIDATION', 'This application upload changed while you chose the PDF. Cancel and choose it again after refreshing.');
    }
    const result = replaceLibraryPdf(database, input.owner, stage);
    stages.remember(stage, 'replace', JSON.stringify(input), result);
    return result;
  });
  register(channels.commitTailored, commitTailoredPdfRequest, (input, event) => {
    const stage = stages.get(input.token, event.sender.id, true);
    if (stage.receipt) {
      if (stage.receipt.operation !== 'commitTailored' || stage.receipt.request !== JSON.stringify(input) || stage.receipt.result.kind !== 'tailored') {
        throw new OperationError('VALIDATION', 'This PDF choice already completed a different operation.');
      }
      return stage.receipt.result.file;
    }
    if (!stage.destination || stage.destination.applicationId !== input.applicationId || stage.destination.expectedVersion !== input.expectedVersion) {
      throw new OperationError('DENIED', 'This PDF was chosen for a different application or upload version. Choose it again.');
    }
    const file = saveResumeFile(database, { slot: 'tailored', applicationId: input.applicationId }, stage.name, stage.bytes, input.expectedVersion, stage.approval);
    const result = { kind: 'tailored' as const, applicationId: input.applicationId, file: { ...file, version: file.version! } };
    stages.remember(stage, 'commitTailored', JSON.stringify(input), result);
    return result.file;
  });
  register(channels.open, openLibraryPdfRequest, (input, event) => {
    const generation = stages.bind(event.sender);
    const selected = input.kind === 'staged' ? stages.get(input.token, event.sender.id) : readLibraryPdf(database, input);
    const file = { name: selected.name, bytes: Uint8Array.from(selected.bytes) };
    return viewer.open(file, () => trusted(event) && stages.isCurrent(event.sender, generation));
  });
  return () => {
    for (const channel of Object.values(channels)) ipcMain.removeHandler(channel);
    stages.dispose();
    viewer.dispose();
  };
}
