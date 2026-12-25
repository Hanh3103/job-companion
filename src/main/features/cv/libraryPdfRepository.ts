import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { libraryFileOwner, type LibraryFileOwner, type LibraryFileReplacement } from '../../../shared/contracts/libraryPdfFiles';
import { OperationError } from '../../infrastructure/ipc/operationError';
import { findLibraryFileMatches } from './libraryFileMatches';
import { getMaster, type MasterFileBytes } from './resumeLibraryRepository';
import { validateResumeFile } from './resumeFileStorage';
import { maxResumeFileBytes } from '../../../shared/contracts/resumeFiles';

export function readLibraryPdf(database: DatabaseSync, value: LibraryFileOwner): MasterFileBytes {
  const owner = libraryFileOwner.parse(value);
  const row = owner.kind === 'master'
    ? database.prepare(`SELECT f.name,f.content FROM master_resume_files f JOIN master_resumes m ON m.id=f.master_id
      WHERE m.id=? AND m.revision=? AND f.size=length(f.content) AND f.size BETWEEN 1 AND ? AND length(f.content) BETWEEN 1 AND ?`)
      .get(owner.id, owner.revision, maxResumeFileBytes, maxResumeFileBytes)
    : database.prepare(`SELECT name,content FROM resume_files WHERE id=? AND application_id=? AND version=?
      AND size=length(content) AND size BETWEEN 1 AND ? AND length(content) BETWEEN 1 AND ?`)
      .get(owner.applicationId, owner.applicationId, owner.version, maxResumeFileBytes, maxResumeFileBytes);
  if (!row || !(row.content instanceof Uint8Array) || !/\.pdf$/i.test(String(row.name))) {
    throw new OperationError('VALIDATION', 'This PDF changed, is unavailable, or exceeds the file limit. Refresh the saved files before opening it.');
  }
  const name = String(row.name);
  validateResumeFile(name, row.content);
  return { name, bytes: Uint8Array.from(row.content) };
}

export function replaceLibraryPdf(database: DatabaseSync, owner: LibraryFileOwner, incoming: MasterFileBytes): LibraryFileReplacement {
  libraryFileOwner.parse(owner);
  validateResumeFile(incoming.name, incoming.bytes);
  if (!/\.pdf$/i.test(incoming.name)) throw new OperationError('VALIDATION', 'Choose a PDF.');
  database.exec('SAVEPOINT library_pdf_replace');
  try {
    const matches = findLibraryFileMatches(database, incoming.name, incoming.bytes.length);
    const selected = matches.find(match => JSON.stringify(match.owner) === JSON.stringify(owner));
    if (!selected) throw new OperationError('VALIDATION', 'The matching file changed. Cancel and choose the PDF again before replacing it.');
    let result: LibraryFileReplacement;
    if (owner.kind === 'master') {
      const now = new Date().toISOString();
      const fileWrite = database.prepare(`UPDATE master_resume_files SET content=?,updated_at=? WHERE master_id=?
        AND EXISTS(SELECT 1 FROM master_resumes WHERE id=? AND revision=?)`).run(incoming.bytes, now, owner.id, owner.id, owner.revision);
      const masterWrite = database.prepare("UPDATE master_resumes SET revision=revision+1,updated_at=?,save_id=NULL,save_file_change='' WHERE id=? AND revision=?").run(now, owner.id, owner.revision);
      if (Number(fileWrite.changes) !== 1 || Number(masterWrite.changes) !== 1) throw new OperationError('VALIDATION', 'This master changed. Refresh before replacing its PDF.');
      result = { kind: 'master', master: getMaster(database, owner.id) };
    } else {
      const now = new Date().toISOString();
      const version = randomUUID();
      const write = database.prepare('UPDATE resume_files SET content=?,updated_at=?,version=? WHERE id=? AND application_id=? AND version=?')
        .run(incoming.bytes, now, version, owner.applicationId, owner.applicationId, owner.version);
      if (Number(write.changes) !== 1) throw new OperationError('VALIDATION', 'This upload changed. Refresh before replacing it.');
      result = { kind: 'tailored', applicationId: owner.applicationId,
        file: { name: selected.file.name, size: incoming.bytes.length, updatedAt: now, version } };
    }
    database.exec('RELEASE library_pdf_replace');
    return result;
  } catch (error) {
    database.exec('ROLLBACK TO library_pdf_replace; RELEASE library_pdf_replace');
    throw error;
  }
}
