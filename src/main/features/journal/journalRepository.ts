import { readJournalInput, syncJournalRecord } from './journalRelationalStore';
import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  savedDayInputSchema, weekInputSchema, reviewInputSchema, positionInputSchema,
  type JournalDay, type JournalWeek, type JournalReview, type JournalKind,
  type JournalReceipt, type PositionTimeline, type ListRequest, type OperationState,
} from '../../../shared/contracts/journal';

export class JournalError extends Error {
  constructor(readonly code: 'VALIDATION' | 'CONFLICT' | 'NOT_FOUND', message: string) {
    super(message);
  }
}
export class JournalWriteError extends Error {
  constructor(readonly code: 'UNKNOWN' | 'ROLLED_BACK', message: string) { super(message); }
}
const rowSchema = z.object({
  record_key: z.string(), data: z.string().nullable(), revision: z.number().int(),
  created_at: z.string(), updated_at: z.string(),
});
const positionSchema = positionInputSchema.extend({ id: z.string().uuid(), end: z.string().nullable() });
export type SavedJournalRecord = JournalDay | JournalWeek | JournalReview;

/** One database instance is one active profile; no cross-profile keys or file paths enter this repository. */
export class JournalRepository {
  constructor(readonly database: DatabaseSync, readonly now: () => string = () => new Date().toISOString()) {}

  get(kind: JournalKind, key: string): SavedJournalRecord | null {
    const raw = this.database.prepare('SELECT * FROM journal_records WHERE kind=? AND record_key=?').get(kind, key);
    if (!raw) return null;
    const row = rowSchema.parse(raw);
    const metadata = { key: row.record_key, revision: row.revision, createdAt: row.created_at, updatedAt: row.updated_at };
    const input = row.data === null ? null : readJournalInput(this.database, kind, key);
    if (kind === 'day') return { ...metadata, input: input === null ? null : savedDayInputSchema.parse(input) };
    if (kind === 'week') return { ...metadata, input: input === null ? null : weekInputSchema.parse(input) };
    return { ...metadata, input: input === null ? null : reviewInputSchema.parse(input) };
  }

  list(request: ListRequest): { records: SavedJournalRecord[]; hasMore: boolean } {
    const { kind, before, offset, purpose = 'saved', excludeKey = '', from = '', to = '' } = request;
    const boundary = kind === 'review' ? "(SELECT period_end FROM journal_reviews WHERE id=record_key)" : 'record_key';
    const order = kind === 'review' && before ? `${boundary} DESC, updated_at DESC, record_key ASC` : kind === 'review' ? 'updated_at DESC, record_key ASC' : 'record_key DESC';
    const weekdays = kind === 'day' && purpose === 'history' ? " AND strftime('%w',record_key) NOT IN ('0','6')" : '';
    const rows = this.database.prepare(
      `SELECT record_key FROM journal_records WHERE kind=? AND data IS NOT NULL AND record_key<>?
      AND (?='' OR ${boundary}<?) AND (?='' OR record_key>=?) AND (?='' OR record_key<=?)${weekdays}
      ORDER BY ${order} LIMIT 21 OFFSET ?`,
    ).all(kind, excludeKey, before, before, from, from, to, to, offset);
    const records = rows.slice(0, 20).map(row => this.get(kind, z.string().parse(row.record_key)));
    return { records: records.filter((record): record is SavedJournalRecord => record !== null), hasMore: rows.length > 20 };
  }

  canonical(receipt: JournalReceipt): JournalReceipt {
    if (receipt.kind === 'positions') return { ...receipt, timeline: this.positions() };
    return { ...receipt, record: this.get(receipt.kind, receipt.key) };
  }

  operation(operationId: string): OperationState {
    const row = this.database.prepare('SELECT receipt FROM journal_operations WHERE operation_id=?').get(operationId);
    if (!row) return { status: 'absent' };
    const receipt = z.object({ kind: z.enum(['day', 'week', 'review', 'positions']), key: z.string(), revision: z.number().int() }).parse(JSON.parse(z.string().parse(row.receipt)));
    return { status: 'committed', receipt: this.canonical(receipt) };
  }

  positions(): PositionTimeline {
    const revision = z.number().int().parse(this.database.prepare('SELECT revision FROM journal_timeline WHERE id=1').get()?.revision);
    const positions = this.database.prepare('SELECT * FROM journal_positions WHERE is_historical=0 AND archived_at IS NULL').all()
      .map(row => ({ ...positionSchema.parse({ id: row.id, title: row.title, start: row.start_date, end: row.end_date, targetRole: row.target_role }), createdAt: z.string().parse(row.created_at), updatedAt: z.string().parse(row.updated_at) }))
      .sort((first, second) => first.start.localeCompare(second.start) || first.id.localeCompare(second.id));
    return { revision, positions };
  }

  write(kind: JournalKind, key: string, input: unknown | null, expectedRevision: number): JournalReceipt {
    const previous = this.get(kind, key);
    if ((previous?.revision ?? 0) !== expectedRevision) {
      throw new JournalError('CONFLICT', 'The saved record changed. Your draft is retained. Compare the saved version before choosing which to keep.');
    }
    const now = this.now();
    const parsed = input === null ? null : kind === 'day' ? savedDayInputSchema.parse(input) : kind === 'week' ? weekInputSchema.parse(input) : reviewInputSchema.parse(input);
    this.database.exec('SAVEPOINT journal_record_write');
    try {
    this.database.prepare(`
      INSERT INTO journal_records(kind, record_key, data, revision, created_at, updated_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(kind, record_key) DO UPDATE SET data=excluded.data, revision=excluded.revision, updated_at=excluded.updated_at
    `).run(kind, key, input === null ? null : JSON.stringify(input), expectedRevision + 1, previous?.createdAt ?? now, now);
    syncJournalRecord(this.database, kind, key, parsed, { revision: expectedRevision + 1, createdAt: previous?.createdAt ?? now, updatedAt: now });
    this.database.exec('RELEASE journal_record_write');
    } catch (error) {
      this.database.exec('ROLLBACK TO journal_record_write; RELEASE journal_record_write');
      throw error;
    }
    return { kind, key, revision: expectedRevision + 1 };
  }

  /** Receipts contain no journal text. Retrying an uncertain operation never writes a second time. */
  mutate(operationId: string, request: unknown, change: () => JournalReceipt): JournalReceipt {
    const fingerprint = createHash('sha256').update(JSON.stringify(request)).digest('hex');
    this.database.exec('BEGIN IMMEDIATE');
    try {
      const existing = this.database.prepare('SELECT fingerprint, receipt FROM journal_operations WHERE operation_id=?').get(operationId);
      if (existing) {
        if (existing.fingerprint !== fingerprint) throw new JournalError('VALIDATION', 'Operation identity was reused for different input.');
        const receipt = z.object({ kind: z.enum(['day', 'week', 'review', 'positions']), key: z.string(), revision: z.number().int() }).parse(JSON.parse(z.string().parse(existing.receipt)));
        this.database.exec('COMMIT');
        return receipt;
      }
      const receipt = change();
      this.database.prepare('INSERT INTO journal_operations(operation_id, fingerprint, receipt) VALUES(?,?,?)')
        .run(operationId, fingerprint, JSON.stringify(receipt));
      this.database.exec('COMMIT');
      return receipt;
    } catch (error) {
      try { this.database.exec('ROLLBACK'); } catch {
        throw new JournalWriteError('UNKNOWN', 'The write outcome could not be confirmed. Reconcile its operation ID before continuing.');
      }
      if (error instanceof JournalError) throw error;
      throw new JournalWriteError('ROLLED_BACK', 'The write was rolled back. Saved data is unchanged and your edits are retained. Retry or cancel.');
    }
  }

  createId(): string {
    return randomUUID();
  }
}
