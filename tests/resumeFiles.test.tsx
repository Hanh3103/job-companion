import { Icon, iconNames } from '../src/renderer/components/ui/Icon';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { renderToStaticMarkup } from 'react-dom/server';
import { openDatabase, currentDatabaseVersion } from '../src/main/infrastructure/database/openDatabase';
import { createLegacyBaseCvTable } from './helpers/legacyBaseCv';
import { saveResumeFile, getResumeFile, validateResumeFile } from '../src/main/features/cv/resumeFileStorage';
import { maxResumeFileBytes, resumeFileTarget } from '../src/shared/contracts/resumeFiles';
import { emptyApplication } from '../src/shared/contracts/application';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { ResumeProgressCard } from '../src/renderer/features/cv/views/ResumeStageDetails';
const pdf = Buffer.from('%PDF-1.7\nfixture');
function fixture(run: (db: DatabaseSync, filename: string) => void): void {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-resume-files-'));
  const filename = path.join(root, 'applications.sqlite');
  const db = openDatabase(filename);
  try { run(db, filename); } finally { db.close(); rmSync(root, { recursive: true, force: true }); }
}
function application(db: DatabaseSync) {
  return new ApplicationService(new SqliteApplicationRepository(db), new SqliteActivityRepository(db)).create({ ...emptyApplication(), position: 'QA Engineer', company: 'Example', status: 'Resume' });
}
test('resume targets reject renderer paths and unknown fields', () => {
  assert.equal(resumeFileTarget.safeParse({ slot: 'master', path: '/private/file.pdf' }).success, false);
  assert.equal(resumeFileTarget.safeParse({ slot: 'tailored', applicationId: '../outside' }).success, false);
  assert.equal(resumeFileTarget.safeParse({ slot: 'master' }).success, true);
});
test('resume file validation checks size, extension, and exact bytes', () => {
  assert.doesNotThrow(() => validateResumeFile('resume.PDF', pdf));
  assert.doesNotThrow(() => validateResumeFile('resume.doc', Buffer.from('d0cf11e0a1b11ae1', 'hex')));
  assert.doesNotThrow(() => validateResumeFile('resume.docx', Buffer.from([80, 75, 3, 4])));
  for (const [name, bytes] of [['resume.exe', pdf], ['resume.pdf', Buffer.alloc(0)], ['resume.pdf', Buffer.from([165, 208, 196, 198, 173])], ['resume.docx', pdf], ['resume.pdf', Buffer.alloc(maxResumeFileBytes + 1)]] as const) assert.throws(() => validateResumeFile(name, bytes));
});
test('resume files replace atomically, persist, and cascade only with their application', () => {
  fixture((db, filename) => {
    const app = application(db);
    const target = { slot: 'tailored', applicationId: app.id } as const;
    saveResumeFile(db, { slot: 'master' }, 'master.pdf', pdf);
    saveResumeFile(db, target, 'first.pdf', pdf);
    assert.throws(() => saveResumeFile(db, target, 'bad.pdf', Buffer.from('not a PDF')));
    assert.equal(getResumeFile(db, target)?.name, 'first.pdf');
    saveResumeFile(db, target, 'replacement.pdf', pdf);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM resume_files').get()?.count, 2);
    const reopened = openDatabase(filename);
    try {
      assert.equal(getResumeFile(reopened, target)?.name, 'replacement.pdf');
      assert.deepEqual(Buffer.from(reopened.prepare('SELECT content FROM resume_files WHERE id=?').get(app.id)?.content as Uint8Array), pdf);
    } finally { reopened.close(); }
    db.prepare('DELETE FROM applications WHERE id=?').run(app.id);
    assert.equal(getResumeFile(db, target), null);
    assert.equal(getResumeFile(db, { slot: 'master' })?.name, 'master.pdf');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    assert.throws(() => saveResumeFile(db, target, 'missing.pdf', pdf));
  });
});
test('version four upgrade preserves application and event data and imports legacy resume text', () => {
  fixture((db, filename) => {
    const app = application(db);
    createLegacyBaseCvTable(db);
    db.prepare('INSERT INTO base_cv VALUES(?,?,?)').run('default', JSON.stringify({ content: 'Keep this text', notes: '' }), app.updatedAt);
    const appBefore = db.prepare('SELECT * FROM applications').all();
    const eventsBefore = db.prepare('SELECT * FROM application_events').all();
    db.exec('DROP TABLE journal_operations; DROP TABLE journal_timeline; DROP TABLE journal_positions; DROP TABLE journal_records; DROP TABLE application_master_resumes; DROP TABLE master_resume_files; DROP TABLE master_resumes; DROP TABLE practice_answers; DROP TABLE interview_prep_notes; DROP TABLE interview_progress; DROP TABLE personal_questions; DROP TABLE resume_progress; DROP TABLE resume_files; PRAGMA user_version=4');
    const upgraded = openDatabase(filename);
    try {
      assert.equal(upgraded.prepare('PRAGMA user_version').get()?.user_version, currentDatabaseVersion);
      assert.deepEqual(upgraded.prepare('SELECT * FROM applications').all(), appBefore);
      assert.deepEqual(upgraded.prepare('SELECT * FROM application_events').all(), eventsBefore);
      assert.equal(upgraded.prepare("SELECT COUNT(*) AS count FROM sqlite_schema WHERE type='table' AND name='base_cv'").get()?.count, 0);
      assert.deepEqual(upgraded.prepare('SELECT text,notes FROM master_resumes').all().map(row => ({ ...row })), [{ text: 'Keep this text', notes: '' }]);
      assert.equal(upgraded.prepare('SELECT COUNT(*) AS count FROM resume_files').get()?.count, 0);
    } finally { upgraded.close(); }
  });
});
test('progress cards render real status without fabricated fit scores', () => {
  const markup = renderToStaticMarkup(<ResumeProgressCard title="Fit assessment" status="Not assessed"><p>Run a local assessment.</p></ResumeProgressCard>);
  assert.ok(markup.includes('Not assessed'));
  assert.equal(markup.includes('76%'), false);
});

test('local icons remain decorative and retain accompanying text labels', () => {
  for (const name of iconNames) {
    const markup = renderToStaticMarkup(<button type="button"><Icon name={name} />Upload resume</button>);
    assert.ok(markup.includes('aria-hidden="true"'));
    assert.ok(markup.includes('focusable="false"'));
    assert.ok(markup.includes('viewBox="0 0 24 24"'));
    assert.ok(markup.includes('stroke="currentColor"'));
    assert.ok(markup.includes('Upload resume'));
    assert.equal(markup.includes('href='), false);
    assert.equal(markup.includes('<image'), false);
    assert.equal(markup.includes('<script'), false);
  }
});

test('progress cards can show an icon without replacing title or status', () => {
  const markup = renderToStaticMarkup(<ResumeProgressCard icon="assessment" title="Fit assessment" status="Not assessed"><p>Run a local assessment.</p></ResumeProgressCard>);
  assert.ok(markup.includes('<svg'));
  assert.ok(markup.includes('Fit assessment'));
  assert.ok(markup.includes('Not assessed'));
});
