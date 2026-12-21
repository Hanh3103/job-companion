import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { maxResumeFileBytes, type ResumeFile, type ResumeFileTarget } from '../../../shared/contracts/resumeFiles';
import { OperationError } from '../../infrastructure/ipc/operationError';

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
function key(target: ResumeFileTarget): string { return target.slot === 'master' ? 'master' : target.applicationId; }
export function getResumeFile(db: DatabaseSync, target: ResumeFileTarget): ResumeFile | null {
  const row = db.prepare('SELECT name,size,updated_at FROM resume_files WHERE id=?').get(key(target));
  return row ? { name: String(row.name), size: Number(row.size), updatedAt: String(row.updated_at) } : null;
}
export function saveResumeFile(db: DatabaseSync, target: ResumeFileTarget, filename: string, bytes: Uint8Array): ResumeFile {
  validateResumeFile(filename, bytes);
  const name = path.basename(filename).slice(0, 200);
  const updatedAt = new Date().toISOString();
  if (target.slot === 'tailored' && !db.prepare('SELECT id FROM applications WHERE id=?').get(target.applicationId)) {
    throw new OperationError('NOT_FOUND', 'This application no longer exists.');
  }
  // One statement replaces metadata and bytes together; no external file can be orphaned.
  db.prepare('INSERT INTO resume_files(id,application_id,name,size,content,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,size=excluded.size,content=excluded.content,updated_at=excluded.updated_at')
    .run(key(target), target.slot === 'master' ? null : target.applicationId, name, bytes.byteLength, bytes, updatedAt);
  return { name, size: bytes.byteLength, updatedAt };
}
