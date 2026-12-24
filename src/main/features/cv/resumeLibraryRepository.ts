import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { applicationInput } from '../../../shared/contracts/application';
import {
  masterFields, saveMasterRequest, masterIdentity, removeMasterRequest,
  copyTailoredRequest, tailoredIdentity, selectMasterRequest,
  type MasterResume, type MasterSummary, type ResumeLibrarySnapshot, type SaveMasterRequest,
} from '../../../shared/contracts/resumeLibrary';
import { OperationError } from '../../infrastructure/ipc/operationError';
import { validateResumeFile } from './resumeFileStorage';
import { assertLibraryFileChoice, type LibraryFileApproval } from './libraryFileMatches';

export interface MasterFileBytes { name: string; bytes: Uint8Array; approval?: LibraryFileApproval }
const masterRow = z.object({
  id: z.string().uuid(), title: z.string(), focus: z.string(), latex: z.string(),
  text: z.string(), notes: z.string(), archived: z.number(), revision: z.number().int().positive(),
  created_at: z.string(), updated_at: z.string(), used_count: z.number(), save_id: z.string().nullable(),
  file_name: z.string().nullable(), file_size: z.number().nullable(), file_updated: z.string().nullable(),
});
const query = `SELECT m.*, f.name AS file_name, f.size AS file_size, f.updated_at AS file_updated,
  (SELECT COUNT(*) FROM application_master_resumes a WHERE a.master_id=m.id) AS used_count
  FROM master_resumes m LEFT JOIN master_resume_files f ON f.master_id=m.id`;

function decodeMaster(value: unknown): MasterResume {
  const row = masterRow.parse(value);
  return {
    id: row.id, revision: row.revision, title: row.title, focus: row.focus, savedOperationId: row.save_id,
    latex: row.latex, text: row.text, notes: row.notes,
    hasLatex: Boolean(row.latex.trim()), hasText: Boolean(row.text.trim()),
    archived: row.archived === 1, usageCount: row.used_count,
    createdAt: row.created_at, updatedAt: row.updated_at,
    file: row.file_name === null ? null : {
      name: row.file_name, size: row.file_size ?? 0, updatedAt: row.file_updated ?? row.updated_at,
    },
  };
}
function summary(master: MasterResume): MasterSummary {
  const { latex, text, notes, savedOperationId, ...metadata } = master;
  return metadata;
}
function transaction<T>(database: DatabaseSync, operation: () => T): T {
  database.exec('SAVEPOINT resume_library_write');
  try {
    const result = operation();
    database.exec('RELEASE resume_library_write');
    return result;
  } catch (error) {
    database.exec('ROLLBACK TO resume_library_write; RELEASE resume_library_write');
    throw error;
  }
}
function assertApplication(database: DatabaseSync, id: string): void {
  if (!database.prepare('SELECT id FROM applications WHERE id=?').get(id)) {
    throw new OperationError('NOT_FOUND', 'This application no longer exists.');
  }
}
function assertRevision(master: MasterResume, revision: number): void {
  if (master.revision !== revision) {
    throw new OperationError('VALIDATION', 'This resume changed. Reopen the saved entry before changing it again.');
  }
}
export function getMaster(database: DatabaseSync, id: string): MasterResume {
  z.string().uuid().parse(id);
  const row = database.prepare(query + ' WHERE m.id=?').get(id);
  if (!row) throw new OperationError('NOT_FOUND', 'This master resume no longer exists.');
  return decodeMaster(row);
}
export function listMasterSummaries(database: DatabaseSync): MasterSummary[] {
  return database.prepare(query + ' ORDER BY m.archived,m.updated_at DESC,m.id').all().map(row => summary(decodeMaster(row)));
}
export function listResumeLibrary(database: DatabaseSync): ResumeLibrarySnapshot {
  const masters = listMasterSummaries(database);
  const tailored = database.prepare(`SELECT f.application_id,f.name,f.size,f.updated_at,f.version,a.data
    FROM resume_files f JOIN applications a ON a.id=f.application_id
    ORDER BY f.updated_at DESC,f.application_id`).all().map(row => {
    const application = applicationInput.parse(JSON.parse(String(row.data)));
    return {
      applicationId: String(row.application_id), position: application.position,
      company: application.company, status: application.status,
      file: { name: String(row.name), size: Number(row.size), updatedAt: String(row.updated_at), version: String(row.version) },
    };
  });
  return { masters, tailored };
}
export function saveMaster(database: DatabaseSync, request: SaveMasterRequest, staged?: MasterFileBytes): MasterResume {
  const parsed = saveMasterRequest.parse(request);
  if (staged) validateResumeFile(staged.name, staged.bytes);
  return transaction(database, () => {
    const exists = database.prepare('SELECT id FROM master_resumes WHERE id=?').get(parsed.id);
    const previous = exists ? getMaster(database, parsed.id) : null;
    if (previous?.savedOperationId === parsed.operationId) {
      const stored = database.prepare('SELECT save_file_change FROM master_resumes WHERE id=?').get(parsed.id);
      const fields = { title: previous.title, focus: previous.focus, latex: previous.latex, text: previous.text, notes: previous.notes };
      if (JSON.stringify(fields) !== JSON.stringify(parsed.input) || stored?.save_file_change !== JSON.stringify(parsed.file)) {
        throw new OperationError('VALIDATION', 'This save identity was already used. Check the saved copy before continuing.');
      }
      return previous;
    }
    if (parsed.file.action === 'staged' && !staged) {
      throw new OperationError('VALIDATION', 'The staged file expired. Choose the PDF again; your text edits are retained.');
    }
    if (previous) {
      if (parsed.revision === null) throw new OperationError('VALIDATION', 'This resume was already saved. Return to the library and reopen it.');
      assertRevision(previous, parsed.revision);
    } else if (parsed.revision !== null) {
      throw new OperationError('NOT_FOUND', 'This master resume no longer exists.');
    }
    if (parsed.file.action === 'staged' && staged) {
      assertLibraryFileChoice(database, staged.name, staged.bytes.length,
        { kind: 'master', id: parsed.id, revision: previous?.revision ?? 0 }, staged.approval);
    }
    const hasFile = parsed.file.action === 'staged' || (parsed.file.action === 'keep' && Boolean(previous?.file));
    const input = masterFields.parse(parsed.input);
    const preservesNotesOnly = previous && !previous.file && !previous.hasLatex && !previous.hasText;
    if (!hasFile && !input.latex.trim() && !input.text.trim() && !preservesNotesOnly) {
      throw new OperationError('VALIDATION', 'Add a PDF, LaTeX source, or reviewed resume text before saving.');
    }
    const now = new Date().toISOString();
    if (previous) {
      database.prepare('UPDATE master_resumes SET title=?,focus=?,latex=?,text=?,notes=?,save_id=?,save_file_change=?,revision=revision+1,updated_at=? WHERE id=?')
        .run(input.title, input.focus, input.latex, input.text, input.notes, parsed.operationId, JSON.stringify(parsed.file), now, parsed.id);
    } else {
      database.prepare('INSERT INTO master_resumes(id,title,focus,latex,text,notes,created_at,updated_at,save_id,save_file_change) VALUES(?,?,?,?,?,?,?,?,?,?)')
        .run(parsed.id, input.title, input.focus, input.latex, input.text, input.notes, now, now, parsed.operationId, JSON.stringify(parsed.file));
    }
    if (parsed.file.action === 'clear') database.prepare('DELETE FROM master_resume_files WHERE master_id=?').run(parsed.id);
    if (parsed.file.action === 'staged' && staged) {
      database.prepare(`INSERT INTO master_resume_files(master_id,name,size,content,updated_at) VALUES(?,?,?,?,?)
        ON CONFLICT(master_id) DO UPDATE SET name=excluded.name,size=excluded.size,content=excluded.content,updated_at=excluded.updated_at`)
        .run(parsed.id, staged.name, staged.bytes.byteLength, staged.bytes, now);
    }
    return getMaster(database, parsed.id);
  });
}
export function removeMaster(database: DatabaseSync, request: z.infer<typeof removeMasterRequest>): null {
  const input = removeMasterRequest.parse(request);
  return transaction(database, () => {
    const master = getMaster(database, input.id);
    assertRevision(master, input.revision);
    if (input.mode === 'archive') {
      database.prepare('UPDATE master_resumes SET archived=1,revision=revision+1,updated_at=? WHERE id=?').run(new Date().toISOString(), input.id);
    } else {
      if (master.usageCount > 0) throw new OperationError('VALIDATION', 'This master is now in use. Refresh the library and archive it instead.');
      database.prepare('DELETE FROM master_resumes WHERE id=?').run(input.id);
    }
    return null;
  });
}
export function restoreMaster(database: DatabaseSync, request: z.infer<typeof masterIdentity>): MasterResume {
  const input = masterIdentity.parse(request);
  return transaction(database, () => {
    assertRevision(getMaster(database, input.id), input.revision);
    database.prepare('UPDATE master_resumes SET archived=0,revision=revision+1,updated_at=? WHERE id=?').run(new Date().toISOString(), input.id);
    return getMaster(database, input.id);
  });
}
function assertTailored(database: DatabaseSync, input: z.infer<typeof tailoredIdentity>): void {
  assertApplication(database, input.applicationId);
  const file = database.prepare('SELECT version FROM resume_files WHERE application_id=?').get(input.applicationId);
  if (!file) throw new OperationError('NOT_FOUND', 'This tailored upload no longer exists.');
  if (file.version !== input.version) throw new OperationError('VALIDATION', 'This upload changed. Refresh the library before continuing.');
}
export function copyTailored(database: DatabaseSync, request: z.infer<typeof copyTailoredRequest>): MasterResume {
  const input = copyTailoredRequest.parse(request);
  return transaction(database, () => {
    assertTailored(database, input);
    const existing = database.prepare('SELECT id FROM master_resumes WHERE copied_from_version=?').get(input.version);
    if (existing) return getMaster(database, String(existing.id));
    const file = database.prepare('SELECT name FROM resume_files WHERE application_id=?').get(input.applicationId);
    const now = new Date().toISOString();
    const title = String(file?.name).replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().slice(0, 200) || 'Copied tailored resume';
    database.prepare('INSERT INTO master_resumes(id,title,focus,latex,text,notes,created_at,updated_at,copied_from_version) VALUES(?,?,?,?,?,?,?,?,?)')
      .run(input.id, title, '', '', '', '', now, now, input.version);
    database.prepare(`INSERT INTO master_resume_files(master_id,name,size,content,updated_at)
      SELECT ?,name,size,content,? FROM resume_files WHERE application_id=?`).run(input.id, now, input.applicationId);
    return getMaster(database, input.id);
  });
}
export function removeTailored(database: DatabaseSync, request: z.infer<typeof tailoredIdentity>): null {
  const input = tailoredIdentity.parse(request);
  return transaction(database, () => {
    assertTailored(database, input);
    database.prepare('DELETE FROM resume_files WHERE application_id=?').run(input.applicationId);
    return null;
  });
}
export function getSelectedMaster(database: DatabaseSync, applicationId: string): MasterResume | null {
  z.string().uuid().parse(applicationId);
  assertApplication(database, applicationId);
  const row = database.prepare('SELECT master_id FROM application_master_resumes WHERE application_id=?').get(applicationId);
  return row ? getMaster(database, String(row.master_id)) : null;
}
export function selectMaster(database: DatabaseSync, request: z.infer<typeof selectMasterRequest>): MasterResume | null {
  const input = selectMasterRequest.parse(request);
  return transaction(database, () => {
    assertApplication(database, input.applicationId);
    if (input.masterId === null) {
      database.prepare('DELETE FROM application_master_resumes WHERE application_id=?').run(input.applicationId);
      return null;
    }
    const master = getMaster(database, input.masterId);
    const existing = getSelectedMaster(database, input.applicationId);
    if (master.archived && existing?.id !== master.id) {
      throw new OperationError('VALIDATION', 'Restore this archived master before selecting it for another application.');
    }
    database.prepare('INSERT INTO application_master_resumes(application_id,master_id) VALUES(?,?) ON CONFLICT(application_id) DO UPDATE SET master_id=excluded.master_id')
      .run(input.applicationId, input.masterId);
    return master;
  });
}
