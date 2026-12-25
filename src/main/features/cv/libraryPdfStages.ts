import { randomUUID } from 'node:crypto';
import type { WebContents } from 'electron';
import type { DatabaseSync } from 'node:sqlite';
import type { StagedMasterFile } from '../../../shared/contracts/resumeLibrary';
import type { LibraryFileOwner, LibraryFileReplacement } from '../../../shared/contracts/libraryPdfFiles';
import { OperationError } from '../../infrastructure/ipc/operationError';
import { findLibraryFileMatches, libraryMatchSnapshot, type LibraryFileApproval } from './libraryFileMatches';
import type { MasterFileBytes } from './resumeLibraryRepository';
import { validateResumeFile } from './resumeFileStorage';

interface PdfStage extends MasterFileBytes {
  token: string;
  senderId: number;
  updatedAt: string;
  expiresAt: number;
  approval?: LibraryFileApproval;
  destination?: { applicationId: string; expectedVersion: string | null };
  receipt?: { operation: 'replace' | 'commitTailored'; request: string; result: LibraryFileReplacement };
  timer: ReturnType<typeof setTimeout>;
}
/** Two live files preserve the editor attachment while a candidate is reviewed. */
export class LibraryPdfStages {
  private readonly entries = new Map<string, PdfStage>();
  private owner: WebContents | null = null;
  private generation = 0;
  private readonly invalidate = (): void => {
    this.generation += 1;
    for (const token of this.entries.keys()) this.release(token);
  };
  bind(contents: WebContents): number {
    if (this.owner !== contents) {
      this.dispose();
      this.owner = contents;
      contents.on('did-start-loading', this.invalidate);
      contents.on('render-process-gone', this.invalidate);
      contents.on('destroyed', this.invalidate);
    }
    return this.generation;
  }
  isCurrent(contents: WebContents, generation: number): boolean {
    return this.owner === contents && generation === this.generation && !contents.isDestroyed();
  }
  add(database: DatabaseSync, senderId: number, file: MasterFileBytes, destination?: PdfStage['destination']): StagedMasterFile {
    validateResumeFile(file.name, file.bytes);
    if (!/\.pdf$/i.test(file.name)) throw new OperationError('VALIDATION', 'Choose a PDF.');
    if (Array.from(this.entries.values()).filter(entry => !entry.receipt).length >= 2) {
      throw new OperationError('VALIDATION', 'Finish or cancel the current PDF choice before choosing another.');
    }
    const token = randomUUID();
    const stage: PdfStage = {
      ...file, bytes: Uint8Array.from(file.bytes), token, senderId, destination,
      updatedAt: new Date().toISOString(), expiresAt: Date.now() + 15 * 60 * 1000, timer: setTimeout(() => this.release(token), 15 * 60 * 1000),
    };
    this.entries.set(token, stage);
    try { return this.describe(database, stage); }
    catch (error) { this.release(token); throw error; }
  }
  get(token: string, senderId: number, allowReceipt = false): PdfStage {
    const stage = this.entries.get(token);
    if (stage && stage.expiresAt <= Date.now()) this.release(token);
    if (!stage || stage.expiresAt <= Date.now() || stage.senderId !== senderId || (stage.receipt && !allowReceipt)) {
      throw new OperationError('VALIDATION', 'This PDF choice expired or was already used. Cancel and choose the PDF again.');
    }
    return stage;
  }
  findForSave(token: string, senderId: number): MasterFileBytes | undefined {
    const stage = this.entries.get(token);
    if (stage && stage.expiresAt <= Date.now()) this.release(token);
    return stage && stage.expiresAt > Date.now() && stage.senderId === senderId && !stage.receipt && !stage.destination ? stage : undefined;
  }
  describe(database: DatabaseSync, stage: PdfStage): StagedMasterFile {
    return { token: stage.token, file: { name: stage.name, size: stage.bytes.length, updatedAt: stage.updatedAt },
      conflicts: findLibraryFileMatches(database, stage.name, stage.bytes.length) };
  }
  approve(database: DatabaseSync, stage: PdfStage, owner: LibraryFileOwner): StagedMasterFile {
    const matches = findLibraryFileMatches(database, stage.name, stage.bytes.length);
    if (!matches.some(match => JSON.stringify(match.owner) === JSON.stringify(owner))) {
      throw new OperationError('VALIDATION', 'The selected matching file changed. Cancel and choose the PDF again.');
    }
    stage.approval = { owner, matches: libraryMatchSnapshot(matches) };
    return this.describe(database, stage);
  }
  remember(stage: PdfStage, operation: 'replace' | 'commitTailored', request: string, result: LibraryFileReplacement): void {
    stage.receipt = { operation, request, result };
    stage.bytes = new Uint8Array();
    const receipts = Array.from(this.entries.values()).filter(entry => entry.receipt);
    for (const old of receipts.slice(0, Math.max(0, receipts.length - 16))) this.release(old.token);
  }
  release(token: string, senderId?: number): void {
    const stage = this.entries.get(token);
    if (!stage || (senderId !== undefined && stage.senderId !== senderId)) return;
    clearTimeout(stage.timer);
    this.entries.delete(token);
  }
  dispose(): void {
    this.invalidate();
    this.owner?.removeListener('did-start-loading', this.invalidate);
    this.owner?.removeListener('render-process-gone', this.invalidate);
    this.owner?.removeListener('destroyed', this.invalidate);
    this.owner = null;
  }
}
