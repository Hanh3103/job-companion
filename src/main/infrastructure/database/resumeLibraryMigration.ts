import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';

// Frozen legacy shape for historical imports; the live base_cv API and table were retired in v11.
const legacyBaseCvInput = z.object({
  content: z.string().max(60000),
  notes: z.string().max(10000),
}).strict();

/** Caller owns the migration transaction. Legacy text and file are independent sources. */
export function migrateResumeLibrary(database: DatabaseSync): void {
  database.exec(`
    CREATE TABLE master_resumes (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      focus TEXT NOT NULL,
      latex TEXT NOT NULL,
      text TEXT NOT NULL,
      notes TEXT NOT NULL,
      archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
      revision INTEGER NOT NULL DEFAULT 1 CHECK(revision > 0),
      save_id TEXT,
      save_file_change TEXT NOT NULL DEFAULT '',
      copied_from_version TEXT UNIQUE,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE master_resume_files (
      master_id TEXT PRIMARY KEY NOT NULL REFERENCES master_resumes(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 8388608),
      content BLOB NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE application_master_resumes (
      application_id TEXT PRIMARY KEY NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
      master_id TEXT NOT NULL REFERENCES master_resumes(id) ON DELETE RESTRICT
    );
    CREATE INDEX applications_by_master_resume ON application_master_resumes(master_id);
  `);
  database.exec("ALTER TABLE resume_files ADD COLUMN version TEXT NOT NULL DEFAULT ''");
  for (const row of database.prepare('SELECT id FROM resume_files').all()) {
    database.prepare('UPDATE resume_files SET version=? WHERE id=?').run(randomUUID(), String(row.id));
  }
  const insert = database.prepare('INSERT INTO master_resumes(id,title,focus,latex,text,notes,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)');
  const legacyText = database.prepare("SELECT data,updated_at FROM base_cv WHERE id='default'").get();
  if (legacyText) {
    const source: unknown = JSON.parse(String(legacyText.data));
    if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('Invalid legacy resume text');
    const record = source as Record<string, unknown>;
    const input = legacyBaseCvInput.parse({
      content: typeof record.content === 'string' ? record.content : '',
      notes: typeof record.notes === 'string' ? record.notes : '',
    });
    if (input.content.trim() || input.notes.trim()) {
      const now = String(legacyText.updated_at);
      insert.run(randomUUID(), 'Imported resume text', '', '', input.content, input.notes, now, now);
    }
  }
  const legacyFile = database.prepare("SELECT name,size,content,updated_at FROM resume_files WHERE id='master'").get();
  if (legacyFile) {
    const id = randomUUID();
    const now = String(legacyFile.updated_at);
    insert.run(id, 'Imported master file', '', '', '', '', now, now);
    database.prepare('INSERT INTO master_resume_files(master_id,name,size,content,updated_at) SELECT ?,name,size,content,updated_at FROM resume_files WHERE id=?').run(id, 'master');
  }
}
