import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { applicationInput, getApplicationInput, type Application } from '../../../shared/contracts/application';
import type { ApplicationRepository } from './applicationRepository';

const databaseRow = z.object({
  id: z.string(),
  data: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

function decodeApplication(row: unknown): Application {
  const record = databaseRow.parse(row);
  const parsed: unknown = JSON.parse(record.data);
  if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) && 'status' in parsed && parsed.status === 'Saved') {
    parsed.status = 'Wishlist';
  }
  return {
    ...applicationInput.parse(parsed),
    id: record.id,
    createdAt: record.created_at,
    updatedAt: record.updated_at,
  };
}

export class SqliteApplicationRepository implements ApplicationRepository {
  constructor(private readonly database: DatabaseSync) {}

  list(): Application[] {
    return this.database.prepare('SELECT * FROM applications').all().map(decodeApplication);
  }

  findById(id: string): Application | null {
    const row = this.database.prepare('SELECT * FROM applications WHERE id=?').get(id);
    return row ? decodeApplication(row) : null;
  }

  create(application: Application): void {
    this.database.prepare(
      'INSERT INTO applications(id,data,created_at,updated_at) VALUES(?,?,?,?)',
    ).run(
      application.id,
      JSON.stringify(getApplicationInput(application)),
      application.createdAt,
      application.updatedAt,
    );
  }

  update(application: Application): boolean {
    const result = this.database.prepare(
      'UPDATE applications SET data=?,updated_at=? WHERE id=?',
    ).run(
      JSON.stringify(getApplicationInput(application)),
      application.updatedAt,
      application.id,
    );
    return Number(result.changes) === 1;
  }

  remove(id: string): boolean {
    const result = this.database.prepare('DELETE FROM applications WHERE id=?').run(id);
    return Number(result.changes) === 1;
  }
}
