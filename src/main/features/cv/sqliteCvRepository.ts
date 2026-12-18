import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  baseCvInput,
  cvDraftInput,
  type BaseCv,
  type BaseCvInput,
  type CvDraft,
  type CvDraftInput,
} from '../../../shared/contracts/cv';
import type { CvRepository } from './cvRepository';

const storedBaseCvRow = z.object({
  id: z.literal('default'),
  data: z.string(),
  updated_at: z.string().datetime(),
});

const storedDraftRow = z.object({
  application_id: z.string().uuid(),
  data: z.string(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

function decodeBaseCv(value: unknown): BaseCv {
  try {
    const row = storedBaseCvRow.parse(value);
    const raw = JSON.parse(row.data) as Record<string, unknown>;
    const parsed = baseCvInput.parse({
      content: typeof raw.content === 'string' ? raw.content : '',
      notes: typeof raw.notes === 'string' ? raw.notes : '',
    });
    return {
      ...parsed,
      updatedAt: row.updated_at,
    };
  } catch {
    throw new Error('Stored resume data is invalid');
  }
}

function decodeDraft(value: unknown): CvDraft {
  try {
    const row = storedDraftRow.parse(value);
    return {
      ...cvDraftInput.parse(JSON.parse(row.data)),
      applicationId: row.application_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch {
    throw new Error('Stored CV draft is invalid');
  }
}

function serializeBaseCv(input: BaseCvInput): string {
  return JSON.stringify(baseCvInput.parse(input));
}

function serializeDraft(input: CvDraftInput): string {
  return JSON.stringify(cvDraftInput.parse(input));
}

export class SqliteCvRepository implements CvRepository {
  constructor(private readonly database: DatabaseSync) {}

  transaction<T>(operation: () => T): T {
    this.database.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      this.database.exec('COMMIT');
      return result;
    } catch (error) {
      this.database.exec('ROLLBACK');
      throw error;
    }
  }

  findBaseCv(): BaseCv | null {
    const row = this.database.prepare('SELECT * FROM base_cv WHERE id=?').get('default');
    return row ? decodeBaseCv(row) : null;
  }

  saveBaseCv(input: BaseCvInput, updatedAt: string): BaseCv {
    const validatedInput = baseCvInput.parse(input);
    this.database.prepare(
      'INSERT INTO base_cv(id,data,updated_at) VALUES(?,?,?) ' +
      'ON CONFLICT(id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at',
    ).run('default', serializeBaseCv(validatedInput), updatedAt);
    return { ...validatedInput, updatedAt };
  }

  findDraft(applicationId: string): CvDraft | null {
    const row = this.database.prepare('SELECT * FROM cv_drafts WHERE application_id=?').get(applicationId);
    return row ? decodeDraft(row) : null;
  }

  saveDraft(applicationId: string, input: CvDraftInput, now: string): CvDraft {
    const validatedInput = cvDraftInput.parse(input);
    this.database.prepare(
      'INSERT INTO cv_drafts(application_id,data,created_at,updated_at) VALUES(?,?,?,?) ' +
      'ON CONFLICT(application_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at',
    ).run(applicationId, serializeDraft(validatedInput), now, now);
    const draft = this.findDraft(applicationId);
    if (!draft) throw new Error('Saved CV draft could not be read');
    return draft;
  }

  removeDraft(applicationId: string): boolean {
    const result = this.database.prepare('DELETE FROM cv_drafts WHERE application_id=?').run(applicationId);
    return Number(result.changes) === 1;
  }
}