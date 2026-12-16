import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  activityEvent, entryInput, interviewFields,
  type ActivityEvent, type ApplicationEntry, type Interview,
} from '../../../shared/contracts/activity';
import type { ActivityRepository } from './activityRepository';

const storedRow = z.object({
  id: z.string().uuid(), application_id: z.string().uuid(), data: z.string(),
  created_at: z.string().datetime(), updated_at: z.string().datetime(),
});

function decodeInterview(value: unknown): Interview {
  try {
    const row = storedRow.extend({ starts_at: z.string().datetime() }).parse(value);
    const input = interviewFields.parse(JSON.parse(row.data));
    const instant = Date.parse(input.localDate + 'T' + input.localTime + ':00' + input.utcOffset);
    if (instant !== Date.parse(row.starts_at)) throw new Error('Interview time mismatch');
    return {
      ...input,
      id: row.id, applicationId: row.application_id, startsAt: row.starts_at,
      createdAt: row.created_at, updatedAt: row.updated_at,
    };
  } catch {
    throw new Error('Stored interview is invalid');
  }
}

function decodeEntry(value: unknown): ApplicationEntry {
  try {
    const row = storedRow.parse(value);
    return {
      ...entryInput.parse(JSON.parse(row.data)),
      id: row.id, applicationId: row.application_id,
      createdAt: row.created_at, updatedAt: row.updated_at,
    };
  } catch {
    throw new Error('Stored entry is invalid');
  }
}

function interviewData(record: Interview): string {
  const { id: _id, applicationId: _applicationId, startsAt: _startsAt,
    createdAt: _createdAt, updatedAt: _updatedAt, ...input } = record;
  return JSON.stringify(interviewFields.parse(input));
}

function entryData(record: ApplicationEntry): string {
  const { id: _id, applicationId: _applicationId,
    createdAt: _createdAt, updatedAt: _updatedAt, ...input } = record;
  return JSON.stringify(entryInput.parse(input));
}

export class SqliteActivityRepository implements ActivityRepository {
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

  append(event: ActivityEvent): void {
    const validated = activityEvent.parse(event);
    this.database.prepare(
      'INSERT INTO application_events(id,application_id,kind,summary,occurred_at) VALUES(?,?,?,?,?)',
    ).run(validated.id, validated.applicationId, validated.kind, validated.summary, validated.occurredAt);
  }

  events(applicationId: string): ActivityEvent[] {
    const rows = this.database.prepare(
      'SELECT id,application_id AS applicationId,kind,summary,occurred_at AS occurredAt FROM application_events WHERE application_id=? ORDER BY occurred_at DESC,id DESC',
    ).all(applicationId);
    try {
      return rows.map((row) => activityEvent.parse(row));
    } catch {
      throw new Error('Stored activity is invalid');
    }
  }

  interviews(applicationId?: string): Interview[] {
    const rows = applicationId === undefined
      ? this.database.prepare('SELECT * FROM interviews ORDER BY starts_at,id').all()
      : this.database.prepare('SELECT * FROM interviews WHERE application_id=? ORDER BY starts_at,id').all(applicationId);
    return rows.map(decodeInterview);
  }

  entries(applicationId?: string): ApplicationEntry[] {
    const rows = applicationId === undefined
      ? this.database.prepare('SELECT * FROM application_entries ORDER BY created_at DESC,id DESC').all()
      : this.database.prepare('SELECT * FROM application_entries WHERE application_id=? ORDER BY created_at DESC,id DESC').all(applicationId);
    return rows.map(decodeEntry);
  }

  findInterview(applicationId: string, id: string): Interview | null {
    const row = this.database.prepare('SELECT * FROM interviews WHERE application_id=? AND id=?').get(applicationId, id);
    return row ? decodeInterview(row) : null;
  }

  findEntry(applicationId: string, id: string): ApplicationEntry | null {
    const row = this.database.prepare('SELECT * FROM application_entries WHERE application_id=? AND id=?').get(applicationId, id);
    return row ? decodeEntry(row) : null;
  }

  createInterview(record: Interview): void {
    this.database.prepare(
      'INSERT INTO interviews(id,application_id,data,starts_at,created_at,updated_at) VALUES(?,?,?,?,?,?)',
    ).run(record.id, record.applicationId, interviewData(record), record.startsAt, record.createdAt, record.updatedAt);
  }

  updateInterview(record: Interview): boolean {
    const result = this.database.prepare(
      'UPDATE interviews SET data=?,starts_at=?,updated_at=? WHERE application_id=? AND id=?',
    ).run(interviewData(record), record.startsAt, record.updatedAt, record.applicationId, record.id);
    return Number(result.changes) === 1;
  }

  createEntry(record: ApplicationEntry): void {
    this.database.prepare(
      'INSERT INTO application_entries(id,application_id,data,created_at,updated_at) VALUES(?,?,?,?,?)',
    ).run(record.id, record.applicationId, entryData(record), record.createdAt, record.updatedAt);
  }

  updateEntry(record: ApplicationEntry): boolean {
    const result = this.database.prepare(
      'UPDATE application_entries SET data=?,updated_at=? WHERE application_id=? AND id=?',
    ).run(entryData(record), record.updatedAt, record.applicationId, record.id);
    return Number(result.changes) === 1;
  }

  removeEntry(applicationId: string, id: string): boolean {
    const result = this.database.prepare('DELETE FROM application_entries WHERE application_id=? AND id=?').run(applicationId, id);
    return Number(result.changes) === 1;
  }
}
