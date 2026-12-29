import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  cvDraftInput,
  type CvDraft,
  type CvDraftInput,
} from '../../../shared/contracts/cv';
import type { CvRepository } from './cvRepository';

const storedDraftRow = z.object({
  application_id: z.string().uuid(),
  data: z.string(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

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
