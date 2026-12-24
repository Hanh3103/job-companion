import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { lstat, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { WebContents } from 'electron';
import { renderToStaticMarkup } from 'react-dom/server';
import { openDatabase } from '../src/main/infrastructure/database/openDatabase';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { emptyApplication } from '../src/shared/contracts/application';
import { emptyMasterFields, type SaveMasterRequest } from '../src/shared/contracts/resumeLibrary';
import { libraryPdfFilename, openLibraryPdfRequest, type LibraryFileOwner } from '../src/shared/contracts/libraryPdfFiles';
import { saveMaster, getMaster, copyTailored, removeMaster, selectMaster, getSelectedMaster } from '../src/main/features/cv/resumeLibraryRepository';
import { saveResumeFile, getResumeFile } from '../src/main/features/cv/resumeFileStorage';
import { findLibraryFileMatches, libraryMatchSnapshot, assertLibraryFileChoice } from '../src/main/features/cv/libraryFileMatches';
import { readLibraryPdf, replaceLibraryPdf } from '../src/main/features/cv/libraryPdfRepository';
import { LibraryPdfStages } from '../src/main/features/cv/libraryPdfStages';
import { LibraryPdfViewer } from '../src/main/features/cv/libraryPdfViewer';
import { LibraryPdfConflictDialog } from '../src/renderer/features/cv/views/LibraryPdfConflictDialog';
import { MasterResumeRow, TailoredResumeRow } from '../src/renderer/features/cv/views/ResumeLibraryPage';

const pdf = Buffer.from('%PDF-1.7\nFictional fixture A');
const replacement = Buffer.from('%PDF-1.7\nFictional fixture B');
function fixture(run: (database: DatabaseSync) => void): void {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-pdf-library-test-'));
  const database = openDatabase(path.join(root, 'fictional.sqlite'));
  try { run(database); } finally { database.close(); rmSync(root, { recursive: true, force: true }); }
}
function application(database: DatabaseSync) {
  return new ApplicationService(new SqliteApplicationRepository(database), new SqliteActivityRepository(database))
    .create({ ...emptyApplication(), company: 'Fictional Company', position: 'Fictional Engineer', status: 'Resume' });
}
function request(): SaveMasterRequest {
  return { operationId: randomUUID(), id: randomUUID(), revision: null,
    input: { ...emptyMasterFields(), title: 'Fictional master', text: 'Reviewed fictional text', latex: 'Unchanged source', notes: 'Unchanged notes' },
    file: { action: 'staged', token: randomUUID() } };
}
function fakeContents() {
  return Object.assign(new EventEmitter(), { id: 17, isDestroyed: () => false }) as unknown as WebContents;
}

test('PDF owner requests reject paths and rename preserves a safe PDF basename', () => {
  assert.equal(openLibraryPdfRequest.safeParse({ kind: 'master', id: randomUUID(), revision: 1, path: '/private/file.pdf' }).success, false);
  assert.equal(openLibraryPdfRequest.safeParse({ kind: 'staged', token: '../file.pdf' }).success, false);
  for (const name of ['../resume.pdf', 'a\\resume.pdf', 'CON.pdf', 'COM1.pdf', 'resume.pdf.exe', 'a\n.pdf', '.pdf']) {
    assert.equal(libraryPdfFilename.safeParse(name).success, false, name);
  }
  assert.equal(libraryPdfFilename.parse(' Hồ sơ mới.PDF '), 'Hồ sơ mới.PDF');
});

test('same name and byte size finds active, archived, and tailored owners but not hidden legacy rows', () => fixture(database => {
  const first = application(database);
  const second = application(database);
  const one = saveResumeFile(database, { slot: 'tailored', applicationId: first.id }, 'Resume.pdf', pdf);
  const two = saveResumeFile(database, { slot: 'tailored', applicationId: second.id }, 'Resume.pdf', replacement);
  const active = copyTailored(database, { applicationId: first.id, version: one.version!, id: randomUUID() });
  const archived = copyTailored(database, { applicationId: second.id, version: two.version!, id: randomUUID() });
  removeMaster(database, { id: archived.id, revision: archived.revision, mode: 'archive' });
  saveResumeFile(database, { slot: 'master' }, 'Resume.pdf', pdf);
  const matches = findLibraryFileMatches(database, ' resume.PDF ', pdf.length);
  assert.equal(matches.length, 4);
  assert.equal(matches.filter(match => match.archived).length, 1);
  assert.equal(matches.filter(match => match.owner.kind === 'tailored').length, 2);
  assert.ok(matches.some(match => match.owner.kind === 'master' && match.owner.id === active.id));
  assert.equal(findLibraryFileMatches(database, 'Resume.pdf', pdf.length + 1).length, 0);
  assert.notDeepEqual(pdf, replacement); // Matching metadata never proves identical contents.
  assert.equal(libraryMatchSnapshot(matches), libraryMatchSnapshot([...matches].reverse()));
}));

test('collision approval is required, rechecked atomically, and cannot be reused after an owner changes', () => fixture(database => {
  const initial = request();
  const master = saveMaster(database, initial, { name: 'Résumé.pdf', bytes: pdf });
  const owner = { kind: 'master' as const, id: master.id, revision: master.revision };
  const approval = { owner, matches: libraryMatchSnapshot(findLibraryFileMatches(database, 'Résumé.PDF', pdf.length)) };
  assert.throws(() => assertLibraryFileChoice(database, 'Résumé.PDF', pdf.length, owner));
  assert.doesNotThrow(() => assertLibraryFileChoice(database, 'Résumé.PDF', pdf.length, owner, approval));
  const saved = saveMaster(database, { ...request(), id: master.id, revision: master.revision }, { name: 'Résumé.PDF', bytes: replacement, approval });
  assert.equal(saved.revision, master.revision + 1);
  assert.throws(() => assertLibraryFileChoice(database, 'Résumé.PDF', pdf.length,
    { ...owner, revision: saved.revision }, approval));
  const another = request();
  assert.throws(() => saveMaster(database, another, { name: 'Résumé.pdf', bytes: pdf }));
  assert.throws(() => getMaster(database, another.id));
  // A different owner arriving after a non-conflicting name was chosen blocks the eventual save.
  const app = application(database);
  assert.equal(findLibraryFileMatches(database, 'renamed.pdf', pdf.length).length, 0);
  saveResumeFile(database, { slot: 'tailored', applicationId: app.id }, 'renamed.pdf', pdf);
  assert.throws(() => saveMaster(database, request(), { name: 'renamed.pdf', bytes: pdf }));
}));

test('immediate replacement changes only selected file bytes and revision, preserving text and links', () => fixture(database => {
  const initial = request();
  const master = saveMaster(database, initial, { name: 'shared.pdf', bytes: pdf });
  const app = application(database);
  selectMaster(database, { applicationId: app.id, masterId: master.id });
  const applicationsBefore = database.prepare('SELECT * FROM applications').all();
  const eventsBefore = database.prepare('SELECT * FROM application_events').all();
  const owner = { kind: 'master' as const, id: master.id, revision: master.revision };
  const result = replaceLibraryPdf(database, owner, { name: 'shared.pdf', bytes: replacement });
  assert.equal(result.kind, 'master');
  const updated = getMaster(database, master.id);
  for (const field of ['title', 'focus', 'text', 'latex', 'notes', 'archived'] as const) assert.equal(updated[field], master[field]);
  assert.equal(updated.revision, master.revision + 1);
  assert.equal(updated.savedOperationId, null); // Old save receipt must not falsely confirm prior PDF bytes.
  assert.equal(getSelectedMaster(database, app.id)?.id, master.id);
  assert.deepEqual(database.prepare('SELECT * FROM applications').all(), applicationsBefore);
  assert.deepEqual(database.prepare('SELECT * FROM application_events').all(), eventsBefore);
  assert.throws(() => readLibraryPdf(database, owner));
  assert.deepEqual(Buffer.from(readLibraryPdf(database, { ...owner, revision: updated.revision }).bytes), replacement);
  assert.throws(() => replaceLibraryPdf(database, owner, { name: 'shared.pdf', bytes: pdf }));
}));

test('tailored replacement rotates upload identity without changing application data or sibling copies', () => fixture(database => {
  const app = application(database);
  const target = { slot: 'tailored' as const, applicationId: app.id };
  const uploaded = saveResumeFile(database, target, 'shared.pdf', pdf);
  const copied = copyTailored(database, { applicationId: app.id, version: uploaded.version!, id: randomUUID() });
  const before = database.prepare('SELECT * FROM applications').all();
  const owner = { kind: 'tailored' as const, applicationId: app.id, version: uploaded.version! };
  const result = replaceLibraryPdf(database, owner, { name: 'shared.pdf', bytes: replacement });
  assert.equal(result.kind, 'tailored');
  assert.notEqual(getResumeFile(database, target)?.version, uploaded.version);
  assert.deepEqual(database.prepare('SELECT * FROM applications').all(), before);
  assert.deepEqual(Buffer.from(readLibraryPdf(database, { kind: 'master', id: copied.id, revision: copied.revision }).bytes), pdf);
  assert.throws(() => readLibraryPdf(database, owner));
  assert.throws(() => saveResumeFile(database, target, 'different.pdf', pdf, uploaded.version));
}));

test('failed immediate replacement rolls file bytes and master revision back together', () => fixture(database => {
  const master = saveMaster(database, request(), { name: 'rollback.pdf', bytes: pdf });
  database.exec("CREATE TRIGGER reject_pdf_replace BEFORE UPDATE ON master_resumes BEGIN SELECT RAISE(ABORT,'fictional failure'); END");
  const owner = { kind: 'master' as const, id: master.id, revision: master.revision };
  assert.throws(() => replaceLibraryPdf(database, owner, { name: 'rollback.pdf', bytes: replacement }));
  assert.deepEqual(getMaster(database, master.id), master);
  assert.deepEqual(Buffer.from(readLibraryPdf(database, owner).bytes), pdf);
}));

test('candidate cancellation preserves the editor stage; tokens are sender-bound, bounded, and invalidated on reload', () => fixture(database => {
  const stages = new LibraryPdfStages();
  const contents = fakeContents();
  const generation = stages.bind(contents);
  try {
    const editor = stages.add(database, contents.id, { name: 'one.pdf', bytes: pdf });
    const candidate = stages.add(database, contents.id, { name: 'two.pdf', bytes: replacement });
    assert.throws(() => stages.add(database, contents.id, { name: 'three.pdf', bytes: pdf }));
    assert.throws(() => stages.get(editor.token, contents.id + 1));
    stages.release(candidate.token, contents.id);
    assert.deepEqual(Buffer.from(stages.get(editor.token, contents.id).bytes), pdf);
    const tailored = stages.add(database, contents.id, { name: 'two.pdf', bytes: pdf }, { applicationId: randomUUID(), expectedVersion: null });
    assert.equal(stages.findForSave(tailored.token, contents.id), undefined);
    contents.emit('did-start-loading');
    assert.equal(stages.isCurrent(contents, generation), false);
    assert.throws(() => stages.get(editor.token, contents.id));
  } finally { stages.dispose(); }
}));

test('wall-clock expiry and committed receipts prevent token reuse while preserving exact retry results', () => fixture(database => {
  const stages = new LibraryPdfStages();
  const contents = fakeContents();
  stages.bind(contents);
  try {
    const expired = stages.add(database, contents.id, { name: 'expired.pdf', bytes: pdf });
    stages.get(expired.token, contents.id).expiresAt = Date.now() - 1;
    assert.throws(() => stages.get(expired.token, contents.id));
    const master = saveMaster(database, request(), { name: 'receipt.pdf', bytes: pdf });
    const candidate = stages.add(database, contents.id, { name: 'receipt.pdf', bytes: replacement });
    const stage = stages.get(candidate.token, contents.id);
    const owner: LibraryFileOwner = { kind: 'master', id: master.id, revision: master.revision };
    const result = replaceLibraryPdf(database, owner, stage);
    const requestIdentity = JSON.stringify({ token: candidate.token, owner });
    stages.remember(stage, 'replace', requestIdentity, result);
    const replay = stages.get(candidate.token, contents.id, true).receipt;
    assert.equal(replay?.operation, 'replace');
    assert.equal(replay?.request, requestIdentity);
    assert.deepEqual(replay?.result, result);
    assert.equal(stage.bytes.length, 0);
    assert.equal(stages.findForSave(candidate.token, contents.id), undefined);
    assert.throws(() => stages.get(candidate.token, contents.id));
    assert.equal(getMaster(database, master.id).revision, master.revision + 1);
  } finally { stages.dispose(); }
}));

test('viewer uses private random PDF copies, keeps them after launch, and cleans up on dispose', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-pdf-viewer-test-'));
  let opened = '';
  const viewer = new LibraryPdfViewer(path.join(root, 'viewer'), async filename => {
    opened = filename;
    assert.deepEqual(await readFile(filename), pdf);
    return '';
  });
  try {
    await viewer.open({ name: '../../untrusted-name.pdf', bytes: pdf }, () => true);
    assert.match(path.basename(opened), /^[0-9a-f-]{36}\.pdf$/);
    assert.equal(path.dirname(path.dirname(opened)), path.join(root, 'viewer'));
    assert.deepEqual(await readFile(opened), pdf);
    if (process.platform !== 'win32') assert.equal((await lstat(opened)).mode & 0o077, 0);
    viewer.dispose();
    await assert.rejects(() => lstat(opened));
  } finally { viewer.dispose(); rmSync(root, { recursive: true, force: true }); }
});

test('failed viewer setup can be retried and launch failure removes only the attempted copy', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-pdf-viewer-retry-test-'));
  const location = path.join(root, 'viewer');
  let fail = true;
  let calls = 0;
  const viewer = new LibraryPdfViewer(location, async () => { calls += 1; return fail ? 'fictional launch error' : ''; });
  try {
    await writeFile(location, 'fictional non-directory');
    await assert.rejects(() => viewer.open({ name: 'resume.pdf', bytes: pdf }, () => true));
    await rm(location);
    await assert.rejects(() => viewer.open({ name: 'resume.pdf', bytes: pdf }, () => false));
    assert.equal(calls, 0);
    await assert.rejects(() => viewer.open({ name: 'resume.pdf', bytes: pdf }, () => true));
    const sessions = await readdir(location);
    assert.equal(sessions.length, 1);
    assert.deepEqual(await readdir(path.join(location, sessions[0]!)), ['.owner']);
    fail = false;
    await viewer.open({ name: 'resume.pdf', bytes: pdf }, () => true);
    assert.equal(calls, 2);
  } finally { viewer.dispose(); rmSync(root, { recursive: true, force: true }); }
});

test('duplicate dialog clearly separates current-editor Save from immediate cross-entry replacement', () => fixture(database => {
  const master = saveMaster(database, request(), { name: 'labels.pdf', bytes: pdf });
  const owner = { kind: 'master' as const, id: master.id, revision: master.revision };
  const stage = { token: randomUUID(), file: master.file!, conflicts: findLibraryFileMatches(database, 'labels.pdf', pdf.length) };
  const own = renderToStaticMarkup(<LibraryPdfConflictDialog stage={stage} currentOwner={owner} onAccept={() => undefined} onReplaced={() => undefined} onCancel={() => undefined} />);
  const other = renderToStaticMarkup(<LibraryPdfConflictDialog stage={stage} currentOwner={null} onAccept={() => undefined} onReplaced={() => undefined} onCancel={() => undefined} />);
  assert.ok(own.includes('Replace on Save'));
  assert.ok(other.includes('Replace saved file now'));
  assert.ok(other.includes('Use new filename'));
  assert.ok(other.includes('Cancel upload'));
  assert.ok(other.includes('Matching metadata does not prove identical contents.'));
  const row = renderToStaticMarkup(<MasterResumeRow master={master} disabled={false} onEdit={() => undefined} onRemove={() => undefined} onRestore={() => undefined} onOpen={() => undefined} />);
  assert.ok(row.includes('Open PDF'));
  const app = application(database);
  const uploaded = saveResumeFile(database, { slot: 'tailored', applicationId: app.id }, 'labels.pdf', pdf);
  const tailored = renderToStaticMarkup(<TailoredResumeRow item={{ applicationId: app.id, company: app.company, position: app.position, status: app.status, file: { ...uploaded, version: uploaded.version! } }} disabled={false} onCopy={() => undefined} onRemove={() => undefined} onOpen={() => undefined} />);
  assert.ok(tailored.includes('Open PDF'));
}));
