import { randomUUID } from 'node:crypto';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { maxResumeFileBytes, type ResumeFile, type ResumeFileTarget } from '../../../shared/contracts/resumeFiles';
import { OperationError } from '../../infrastructure/ipc/operationError';
import { assertLibraryFileChoice, findLibraryFileMatches, type LibraryFileApproval } from './libraryFileMatches';

export function validateResumeFile(name: string, bytes: Uint8Array): void {
  const ext = path.extname(name).toLowerCase();
  const header = Buffer.from(bytes.subarray(0, 8));
  const valid = ext === '.pdf' ? header.subarray(0, 5).equals(Buffer.from('%PDF-'))
    : ext === '.doc' ? header.equals(Buffer.from('d0cf11e0a1b11ae1', 'hex'))
    : ext === '.docx' && header.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4]));
  if (!bytes.length || bytes.length > maxResumeFileBytes || !valid) {
    throw new OperationError('VALIDATION', 'Choose a PDF, DOC, or DOCX file up to 8 MiB with a matching file header.');
  }
}
function key(target: ResumeFileTarget): string {
  return target.slot === 'master' ? 'master' : target.applicationId;
}
export function getResumeFile(database: DatabaseSync, target: ResumeFileTarget): ResumeFile | null {
  const row = database.prepare('SELECT name,size,updated_at,version FROM resume_files WHERE id=?').get(key(target));
  return row ? { name: String(row.name), size: Number(row.size), updatedAt: String(row.updated_at), version: String(row.version) } : null;
}
/** expectedVersion is mandatory at IPC; trusted seed/test callers may omit it. */
export function saveResumeFile(database: DatabaseSync, target: ResumeFileTarget, filename: string, bytes: Uint8Array, expectedVersion?: string | null, approval?: LibraryFileApproval): ResumeFile {
  validateResumeFile(filename, bytes);
  const basename = path.basename(filename);
  const extension = path.extname(basename);
  const name = basename.slice(0, -extension.length).slice(0, 200 - extension.length) + extension;
  database.exec('SAVEPOINT resume_file_write');
  try {
    const previous = getResumeFile(database, target);
    if (expectedVersion !== undefined && (previous?.version ?? null) !== expectedVersion) {
      throw new OperationError('VALIDATION', 'This upload changed. Reload the saved files before replacing it.');
    }
    if (target.slot === 'tailored' && !database.prepare('SELECT id FROM applications WHERE id=?').get(target.applicationId)) {
      throw new OperationError('NOT_FOUND', 'This application no longer exists.');
    }
    if (expectedVersion !== undefined && extension.toLowerCase() === '.pdf') {
      if (target.slot === 'tailored') {
        assertLibraryFileChoice(database, name, bytes.length, { kind: 'tailored', applicationId: target.applicationId, version: previous?.version ?? '' }, approval);
      } else if (findLibraryFileMatches(database, name, bytes.length).length) {
        throw new OperationError('VALIDATION', 'A matching PDF exists. Use the Resume library to replace or rename it.');
      }
    }
    const updatedAt = new Date().toISOString();
    const version = randomUUID();
    database.prepare(`INSERT INTO resume_files(id,application_id,name,size,content,updated_at,version) VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,size=excluded.size,content=excluded.content,updated_at=excluded.updated_at,version=excluded.version`)
      .run(key(target), target.slot === 'master' ? null : target.applicationId, name, bytes.byteLength, bytes, updatedAt, version);
    database.exec('RELEASE resume_file_write');
    return { name, size: bytes.byteLength, updatedAt, version };
  } catch (error) {
    database.exec('ROLLBACK TO resume_file_write; RELEASE resume_file_write');
    throw error;
  }
}
