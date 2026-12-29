import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { renderToStaticMarkup } from 'react-dom/server';
import { openDatabase, currentDatabaseVersion } from '../src/main/infrastructure/database/openDatabase';
import { createLegacyBaseCvTable } from './helpers/legacyBaseCv';
import {
  listResumeLibrary, getMaster, saveMaster, removeMaster, restoreMaster,
  copyTailored, removeTailored, selectMaster, getSelectedMaster,
} from '../src/main/features/cv/resumeLibraryRepository';
import { getResumeFile, saveResumeFile } from '../src/main/features/cv/resumeFileStorage';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { emptyApplication } from '../src/shared/contracts/application';
import { emptyMasterFields, saveMasterRequest, masterFields, tailoredIdentity, selectMasterRequest, type MasterFields, type SaveMasterRequest } from '../src/shared/contracts/resumeLibrary';
import { chooseResumeFileRequest } from '../src/shared/contracts/resumeFiles';
import { MasterResumeRow, TailoredResumeRow } from '../src/renderer/features/cv/views/ResumeLibraryPage';
import { masterEditorIsDirty, type MasterEditorState } from '../src/renderer/features/cv/presenters/useResumeLibraryPresenter';

const pdf = Buffer.from('%PDF-1.7\nFictional library fixture');
function fixture(run: (database: DatabaseSync, filename: string) => void): void {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-library-'));
  const filename = path.join(root, 'applications.sqlite');
  const database = openDatabase(filename);
  try { run(database, filename); } finally { database.close(); rmSync(root, { recursive: true, force: true }); }
}
function request(fields: Partial<MasterFields> = {}): SaveMasterRequest {
  return {
    operationId: randomUUID(), id: randomUUID(), revision: null,
    input: { ...emptyMasterFields(), title: 'Backend master', text: 'Reviewed TypeScript resume', ...fields },
    file: { action: 'keep' },
  };
}
function application(database: DatabaseSync) {
  return new ApplicationService(new SqliteApplicationRepository(database), new SqliteActivityRepository(database))
    .create({ ...emptyApplication(), company: 'Fictional Company', position: 'TypeScript Engineer', status: 'Resume' });
}
function downgradeToSix(database: DatabaseSync): void {
  database.exec('DROP TABLE journal_operations; DROP TABLE journal_timeline; DROP TABLE journal_positions; DROP TABLE journal_records; DROP TABLE application_master_resumes; DROP TABLE master_resume_files; DROP TABLE master_resumes; DROP TABLE practice_answers; DROP TABLE interview_prep_notes; DROP TABLE interview_progress; DROP TABLE personal_questions; ALTER TABLE resume_files DROP COLUMN version; PRAGMA user_version=6');
}

test('library contracts reject paths, unknown fields, oversized sources, and missing upload versions', () => {
  const input = request();
  assert.equal(saveMasterRequest.safeParse(input).success, true);
  assert.equal(saveMasterRequest.safeParse({ ...input, path: '/outside/resume.pdf' }).success, false);
  assert.equal(saveMasterRequest.safeParse({ ...input, file: { action: 'staged', path: '/outside' } }).success, false);
  assert.equal(masterFields.safeParse({ ...input.input, latex: 'x'.repeat(60001) }).success, false);
  assert.equal(masterFields.safeParse({ ...input.input, title: '  ' }).success, false);
  assert.equal(tailoredIdentity.safeParse({ applicationId: randomUUID(), updatedAt: new Date().toISOString() }).success, false);
  assert.equal(selectMasterRequest.safeParse({ applicationId: randomUUID(), masterId: '../master' }).success, false);
  assert.equal(chooseResumeFileRequest.safeParse({ target: { slot: 'master' }, expectedVersion: null }).success, true);
  assert.equal(chooseResumeFileRequest.safeParse({ target: { slot: 'master' } }).success, false);
});

test('masters preserve separate LaTeX and reviewed text across reopen, without leaking sources in the list', () => {
  fixture((database, filename) => {
    const input = request({ title: 'Hồ sơ tiếng Việt', latex: '\\documentclass{article}\nPrivate fictional source', text: '', notes: 'Private fictional note' });
    const saved = saveMaster(database, input);
    assert.equal(saved.hasLatex, true);
    assert.equal(saved.hasText, false);
    assert.equal(saved.file, null);
    assert.equal(saved.usageCount, 0);
    assert.equal(JSON.stringify(listResumeLibrary(database)).includes('Private fictional'), false);
    const reopened = openDatabase(filename);
    try { assert.deepEqual(getMaster(reopened, saved.id), saved); } finally { reopened.close(); }
  });
});

test('master saves are idempotent after a lost response and reject stale revisions', () => {
  fixture(database => {
    const input = { ...request(), file: { action: 'staged' as const, token: randomUUID() } };
    const saved = saveMaster(database, input, { name: 'master.pdf', bytes: pdf });
    assert.deepEqual(saveMaster(database, input), saved);
    assert.equal(listResumeLibrary(database).masters.length, 1);
    const changed = saveMaster(database, { ...request(), id: saved.id, revision: saved.revision, input: { ...input.input, title: 'Updated master' } });
    assert.equal(changed.revision, saved.revision + 1);
    assert.throws(() => saveMaster(database, { ...request(), id: saved.id, revision: saved.revision }));
    assert.equal(getMaster(database, saved.id).title, 'Updated master');
  });
});

test('failed file replacement rolls metadata and binary bytes back together', () => {
  fixture(database => {
    const input = { ...request(), file: { action: 'staged' as const, token: randomUUID() } };
    const saved = saveMaster(database, input, { name: 'master.pdf', bytes: pdf });
    database.exec("CREATE TRIGGER reject_library_file BEFORE UPDATE ON master_resume_files BEGIN SELECT RAISE(ABORT,'fixture failure'); END");
    assert.throws(() => saveMaster(database, { ...request({ title: 'Must roll back' }), id: saved.id, revision: saved.revision, file: { action: 'staged', token: randomUUID() } }, { name: 'new.pdf', bytes: Buffer.from('%PDF-2.0\nreplacement') }));
    assert.deepEqual(getMaster(database, saved.id), saved);
    const row = database.prepare('SELECT content FROM master_resume_files WHERE master_id=?').get(saved.id);
    assert.deepEqual(Buffer.from(row?.content as Uint8Array), pdf);
    assert.throws(() => saveMaster(database, { ...request(), file: { action: 'staged', token: randomUUID() } }));
  });
});

test('copying keeps tailored bytes independent, derives usage from links, and protects referenced masters', () => {
  fixture(database => {
    const first = application(database);
    const second = application(database);
    const target = { slot: 'tailored' as const, applicationId: first.id };
    const uploaded = saveResumeFile(database, target, 'Tailored_Backend.pdf', pdf);
    const version = uploaded.version!;
    const copied = copyTailored(database, { applicationId: first.id, version, id: randomUUID() });
    assert.equal(copyTailored(database, { applicationId: first.id, version, id: randomUUID() }).id, copied.id);
    assert.equal(listResumeLibrary(database).masters.length, 1);
    assert.equal(copied.usageCount, 0);
    assert.deepEqual(getResumeFile(database, target), uploaded);
    assert.equal(getSelectedMaster(database, first.id), null);
    selectMaster(database, { applicationId: first.id, masterId: copied.id });
    assert.equal(getMaster(database, copied.id).usageCount, 1);
    assert.throws(() => removeMaster(database, { id: copied.id, revision: copied.revision, mode: 'delete' }));
    removeMaster(database, { id: copied.id, revision: copied.revision, mode: 'archive' });
    assert.equal(getSelectedMaster(database, first.id)?.archived, true);
    assert.throws(() => selectMaster(database, { applicationId: second.id, masterId: copied.id }));
    const archived = getMaster(database, copied.id);
    const restored = restoreMaster(database, { id: archived.id, revision: archived.revision });
    selectMaster(database, { applicationId: second.id, masterId: restored.id });
    assert.equal(getMaster(database, restored.id).usageCount, 2);
    database.prepare('DELETE FROM applications WHERE id=?').run(first.id);
    assert.equal(getMaster(database, restored.id).usageCount, 1);
    assert.equal(getResumeFile(database, target), null);
    selectMaster(database, { applicationId: second.id, masterId: null });
    removeMaster(database, { id: restored.id, revision: restored.revision, mode: 'delete' });
    assert.equal(listResumeLibrary(database).masters.length, 0);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM master_resume_files').get()?.count, 0);
    assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
  });
});

test('stale versions cannot replace, delete, or copy a newer tailored file, even after deletion and reupload', () => {
  fixture(database => {
    const app = application(database);
    const target = { slot: 'tailored' as const, applicationId: app.id };
    const old = saveResumeFile(database, target, 'old.pdf', pdf, null);
    const current = saveResumeFile(database, target, 'current.pdf', pdf, old.version!);
    assert.notEqual(old.version, current.version);
    assert.throws(() => saveResumeFile(database, target, 'stale.pdf', pdf, old.version!));
    assert.throws(() => removeTailored(database, { applicationId: app.id, version: old.version! }));
    assert.throws(() => copyTailored(database, { applicationId: app.id, version: old.version!, id: randomUUID() }));
    removeTailored(database, { applicationId: app.id, version: current.version! });
    const reuploaded = saveResumeFile(database, target, 'new.pdf', pdf, null);
    assert.notEqual(reuploaded.version, old.version);
    assert.throws(() => removeTailored(database, { applicationId: app.id, version: current.version! }));
    assert.equal(getResumeFile(database, target)?.name, 'new.pdf');
  });
});

test('merged-schema migration imports legacy text and file independently and reopens without duplicates', () => {
  fixture((database, filename) => {
    const app = application(database);
    const now = '2026-12-21T12:00:00.000Z';
    const originalText = JSON.stringify({ content: 'Reviewed tiếng Việt', notes: 'Keep notes' });
    createLegacyBaseCvTable(database);
    database.prepare('INSERT INTO base_cv VALUES(?,?,?)').run('default', originalText, now);
    saveResumeFile(database, { slot: 'master' }, 'legacy.pdf', pdf);
    saveResumeFile(database, { slot: 'tailored', applicationId: app.id }, 'tailored.pdf', pdf);
    const original = database.prepare('SELECT id,name,size,content,updated_at FROM resume_files ORDER BY id').all();
    downgradeToSix(database);
    const migrated = openDatabase(filename);
    try {
      assert.equal(migrated.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
      const library = listResumeLibrary(migrated);
      assert.equal(library.masters.length, 2);
      const text = library.masters.find(master => master.hasText)!;
      const file = library.masters.find(master => master.file)!;
      assert.notEqual(text.id, file.id);
      assert.equal(getMaster(migrated, text.id).text, 'Reviewed tiếng Việt');
      assert.equal(getMaster(migrated, text.id).notes, 'Keep notes');
      assert.equal(getMaster(migrated, file.id).text, '');
      assert.equal(getSelectedMaster(migrated, app.id), null);
      assert.deepEqual(migrated.prepare('SELECT id,name,size,content,updated_at FROM resume_files ORDER BY id').all(), original);
      assert.equal(migrated.prepare("SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name='base_cv'").get()?.count, 0);
      const reopened = openDatabase(filename);
      try { assert.deepEqual(listResumeLibrary(reopened), library); } finally { reopened.close(); }
    } finally { migrated.close(); }
  });
});

test('an invalid legacy import rolls back all merged-schema DDL and upload identity changes', () => {
  fixture((database, filename) => {
    createLegacyBaseCvTable(database);
    database.prepare('INSERT INTO base_cv VALUES(?,?,?)').run('default', JSON.stringify({ content: 'x'.repeat(60001), notes: '' }), '2026-12-21T12:00:00.000Z');
    downgradeToSix(database);
    assert.throws(() => openDatabase(filename));
    assert.equal(database.prepare('PRAGMA user_version').get()?.user_version, 6);
    assert.equal(database.prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE name='master_resumes'").get()?.count, 0);
    assert.equal(database.prepare('PRAGMA table_info(resume_files)').all().some(row => row.name === 'version'), false);
    assert.ok(String(database.prepare('SELECT data FROM base_cv').get()?.data).includes('xxx'));
  });
});

test('dirty state protects source clears and unconfirmed saves, including unchanged field values', () => {
  const fields = { ...emptyMasterFields(), title: 'Master', text: 'Reviewed fixture' };
  const editor: MasterEditorState = { operationId: randomUUID(), id: randomUUID(), revision: 1, fields, baseline: fields, originalFile: null, staged: null, fileChange: { action: 'keep' } };
  assert.equal(masterEditorIsDirty(editor, false), false);
  assert.equal(masterEditorIsDirty(editor, true), true);
  assert.equal(masterEditorIsDirty({ ...editor, fileChange: { action: 'clear' } }, false), true);
});

test('library rows render truthful source-only states, usage, dates, icons, and real application status colors', () => {
  fixture(database => {
    const master = saveMaster(database, request({ text: '', latex: 'Fictional source' }));
    const markup = renderToStaticMarkup(<MasterResumeRow master={master} disabled={false} onEdit={() => undefined} onRemove={() => undefined} onRestore={() => undefined} />);
    assert.ok(markup.includes('Source/text only'));
    assert.ok(markup.includes('Used in 0 apps'));
    assert.ok(markup.includes('Updated'));
    assert.ok(markup.includes('Reviewed text needed'));
    assert.ok(markup.includes('<svg'));
    assert.equal(markup.includes('fonts.googleapis'), false);
    const app = application(database);
    saveResumeFile(database, { slot: 'tailored', applicationId: app.id }, 'Tailored.pdf', pdf);
    const item = listResumeLibrary(database).tailored[0]!;
    const tailored = renderToStaticMarkup(<TailoredResumeRow item={item} disabled={false} onCopy={() => undefined} onRemove={() => undefined} />);
    assert.ok(tailored.includes('status-resume'));
    assert.ok(tailored.includes('Copy to Master'));
    assert.equal(tailored.includes('Move to Master'), false);
  });
});

test('recording an applied date checks the current upload inside the application/audit transaction', () => {
  fixture(database => {
    const app = application(database);
    const target = { slot: 'tailored' as const, applicationId: app.id };
    const service = new ApplicationService(new SqliteApplicationRepository(database), new SqliteActivityRepository(database), {
      verifyTailoredUpload: (applicationId, version) => {
        if (getResumeFile(database, { slot: 'tailored', applicationId })?.version !== version) throw new Error('Stale or missing fixture upload');
      },
    });
    const old = saveResumeFile(database, target, 'old.pdf', pdf, null);
    const current = saveResumeFile(database, target, 'current.pdf', pdf, old.version!);
    const before = database.prepare('SELECT * FROM applications WHERE id=?').get(app.id);
    const events = database.prepare('SELECT * FROM application_events WHERE application_id=?').all(app.id);
    assert.throws(() => service.recordApplied(app.id, '2026-12-21', old.version!));
    assert.deepEqual(database.prepare('SELECT * FROM applications WHERE id=?').get(app.id), before);
    assert.deepEqual(database.prepare('SELECT * FROM application_events WHERE application_id=?').all(app.id), events);
    removeTailored(database, { applicationId: app.id, version: current.version! });
    assert.throws(() => service.recordApplied(app.id, '2026-12-21', current.version!));
    const final = saveResumeFile(database, target, 'final.pdf', pdf, null);
    const saved = service.recordApplied(app.id, '2026-12-21', final.version!);
    assert.equal(saved.appliedDate, '2026-12-21');
    assert.equal(saved.status, 'Resume');
    assert.deepEqual(service.recordApplied(app.id, '2026-12-21', final.version!), saved);
    assert.equal(database.prepare('SELECT COUNT(*) AS count FROM application_events WHERE application_id=?').get(app.id)?.count, events.length + 1);
  });
});

test('master library rows place usage before Open PDF, Edit, and removal actions', () => {
  const now = '2026-12-25T01:00:00.000Z';
  for (const usageCount of [0, 1, 2]) {
    const master = {
      id: randomUUID(), revision: 1, title: 'Fictional ordering fixture', focus: '', hasLatex: false,
      hasText: true, archived: false, file: { name: 'fictional.pdf', size: 2048, updatedAt: now },
      usageCount, createdAt: now, updatedAt: now,
    };
    const markup = renderToStaticMarkup(<MasterResumeRow master={master} disabled={false}
      onEdit={() => undefined} onRemove={() => undefined} onRestore={() => undefined} onOpen={() => undefined} />);
    const actions = markup.slice(markup.indexOf('<div class="resume-library-actions">'));
    const usage = actions.indexOf(`Used in ${usageCount} ${usageCount === 1 ? 'app' : 'apps'}`);
    const open = actions.indexOf('>Open PDF</button>');
    const edit = actions.indexOf('aria-label="Edit ');
    const removal = actions.indexOf(usageCount ? 'aria-label="Archive ' : 'aria-label="Delete ');
    assert.ok(usage >= 0 && usage < open && open < edit && edit < removal);
    assert.match(actions, /^<div class="resume-library-actions"><span>Used in /);
  }
});
