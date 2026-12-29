import { createHash, randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  dayInputSchema, weekInputSchema, reviewInputSchema, positionInputSchema,
  type JournalDay, type JournalWeek, type JournalReview, type JournalKind,
  type JournalReceipt, type PositionTimeline,
} from '../../../shared/contracts/journal';

export class JournalError extends Error {
  constructor(readonly code: 'VALIDATION' | 'CONFLICT' | 'NOT_FOUND', message: string) {
    super(message);
  }
}
const rowSchema = z.object({
  record_key: z.string(), data: z.string().nullable(), revision: z.number().int(),
  created_at: z.string(), updated_at: z.string(),
});
const positionSchema = positionInputSchema.extend({ id: z.string().uuid(), end: z.string().nullable() });
export type SavedJournalRecord = JournalDay | JournalWeek | JournalReview;

/** One database instance is one active profile; no cross-profile keys or file paths enter this repository. */
export class JournalRepository {
  constructor(readonly database: DatabaseSync) {}

  get(kind: JournalKind, key: string): SavedJournalRecord | null {
    const raw = this.database.prepare('SELECT * FROM journal_records WHERE kind=? AND record_key=?').get(kind, key);
    if (!raw) return null;
    const row = rowSchema.parse(raw);
    const metadata = { key: row.record_key, revision: row.revision, createdAt: row.created_at, updatedAt: row.updated_at };
    if (kind === 'day') return { ...metadata, input: row.data === null ? null : dayInputSchema.parse(JSON.parse(row.data)) };
    if (kind === 'week') return { ...metadata, input: row.data === null ? null : weekInputSchema.parse(JSON.parse(row.data)) };
    return { ...metadata, input: row.data === null ? null : reviewInputSchema.parse(JSON.parse(row.data)) };
  }

  list(kind: JournalKind, before: string, offset: number): { records: SavedJournalRecord[]; hasMore: boolean } {
    const order = kind === 'review' && before ? "json_extract(data, '$.to') DESC, updated_at DESC, record_key ASC" : kind === 'review' ? 'updated_at DESC, record_key ASC' : 'record_key DESC';
    const boundary = kind === 'review' ? "json_extract(data, '$.to')" : 'record_key';
    const rows = this.database.prepare(
      `SELECT record_key FROM journal_records WHERE kind=? AND data IS NOT NULL AND (?='' OR ${boundary}<?) ORDER BY ${order} LIMIT 21 OFFSET ?`,
    ).all(kind, before, before, offset);
    const records = rows.slice(0, 20).map(row => this.get(kind, z.string().parse(row.record_key)));
    return { records: records.filter((record): record is SavedJournalRecord => record !== null), hasMore: rows.length > 20 };
  }

  positions(): PositionTimeline {
    const revision = z.number().int().parse(this.database.prepare('SELECT revision FROM journal_timeline WHERE id=1').get()?.revision);
    const positions = this.database.prepare('SELECT data FROM journal_positions').all()
      .map(row => positionSchema.parse(JSON.parse(z.string().parse(row.data))))
      .sort((first, second) => first.start.localeCompare(second.start) || first.id.localeCompare(second.id));
    return { revision, positions };
  }

  write(kind: JournalKind, key: string, input: unknown | null, expectedRevision: number): JournalReceipt {
    const previous = this.get(kind, key);
    if ((previous?.revision ?? 0) !== expectedRevision) {
      throw new JournalError('CONFLICT', 'The saved record changed. Your draft is retained. Compare the saved version before choosing which to keep.');
    }
    const now = new Date().toISOString();
    this.database.prepare(`
      INSERT INTO journal_records(kind, record_key, data, revision, created_at, updated_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(kind, record_key) DO UPDATE SET data=excluded.data, revision=excluded.revision, updated_at=excluded.updated_at
    `).run(kind, key, input === null ? null : JSON.stringify(input), expectedRevision + 1, previous?.createdAt ?? now, now);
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
      this.database.exec('ROLLBACK');
      throw error;
    }
  }

  createId(): string {
    return randomUUID();
  }
}
