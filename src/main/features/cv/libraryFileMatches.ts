import type { DatabaseSync } from 'node:sqlite';
import { applicationInput } from '../../../shared/contracts/application';
import { libraryOwnerKey, type LibraryFileOwner, type LibraryFileMatch } from '../../../shared/contracts/libraryPdfFiles';
import { OperationError } from '../../infrastructure/ipc/operationError';

export interface LibraryFileApproval {
  owner: LibraryFileOwner;
  matches: string;
}
export function normalizedPdfName(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase();
}
export function findLibraryFileMatches(database: DatabaseSync, name: string, size: number): LibraryFileMatch[] {
  const matches: LibraryFileMatch[] = [];
  const expectedName = normalizedPdfName(name);
  for (const row of database.prepare(`SELECT m.id,m.title,m.archived,m.revision,f.name,f.size,f.updated_at
    FROM master_resume_files f JOIN master_resumes m ON m.id=f.master_id WHERE f.size=?`).all(size)) {
    if (normalizedPdfName(String(row.name)) !== expectedName) continue;
    matches.push({ owner: { kind: 'master', id: String(row.id), revision: Number(row.revision) },
      label: String(row.title), archived: row.archived === 1,
      file: { name: String(row.name), size: Number(row.size), updatedAt: String(row.updated_at) } });
  }
  for (const row of database.prepare(`SELECT f.application_id,f.version,f.name,f.size,f.updated_at,a.data
    FROM resume_files f JOIN applications a ON a.id=f.application_id WHERE f.id=f.application_id AND f.size=?`).all(size)) {
    if (normalizedPdfName(String(row.name)) !== expectedName) continue;
    const application = applicationInput.parse(JSON.parse(String(row.data)));
    matches.push({ owner: { kind: 'tailored', applicationId: String(row.application_id), version: String(row.version) },
      label: application.position + ' — ' + application.company, archived: false,
      file: { name: String(row.name), size: Number(row.size), updatedAt: String(row.updated_at), version: String(row.version) } });
  }
  return matches;
}
export function libraryMatchSnapshot(matches: LibraryFileMatch[]): string {
  return JSON.stringify(matches.map(match => JSON.stringify([match.owner, match.file.name, match.file.size])).sort());
}
export function assertLibraryFileChoice(database: DatabaseSync, name: string, size: number, owner: LibraryFileOwner, approval?: LibraryFileApproval): void {
  const matches = findLibraryFileMatches(database, name, size);
  if (!matches.length) return;
  if (approval && JSON.stringify(approval.owner) === JSON.stringify(owner)
    && approval.matches === libraryMatchSnapshot(matches)
    && matches.some(match => libraryOwnerKey(match.owner) === libraryOwnerKey(owner))) return;
  throw new OperationError('VALIDATION', 'A PDF with this name and size exists in the library. Choose the PDF again and select Replace or Rename. No file was overwritten.');
}
