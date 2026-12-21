import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { renderToStaticMarkup } from 'react-dom/server';
import { applicationInput, emptyApplication } from '../src/shared/contracts/application';
import {
  resumeProgressInput,
  resumeStatusOptions,
  type ResumeStep,
} from '../src/shared/contracts/resumeProgress';
import { openDatabase } from '../src/main/infrastructure/database/openDatabase';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { getResumeFile, saveResumeFile } from '../src/main/features/cv/resumeFileStorage';
import {
  getResumeProgress,
  saveResumeProgress,
} from '../src/main/features/cv/resumeProgressStorage';
import { isResumeProgressDirty } from '../src/renderer/features/cv/presenters/useResumeProgressPresenter';
import {
  ResumeStatusControl,
  resumeStatusTone,
} from '../src/renderer/features/cv/views/ResumeStatusControl';

function fixture(
  run: (db: DatabaseSync, filename: string, service: ApplicationService) => void,
): void {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-progress-'));
  const filename = path.join(root, 'applications.sqlite');
  const db = openDatabase(filename);

  try {
    run(
      db,
      filename,
      new ApplicationService(
        new SqliteApplicationRepository(db),
        new SqliteActivityRepository(db),
      ),
    );
  } finally {
    db.close();
    rmSync(root, { recursive: true, force: true });
  }
}

const input = applicationInput.parse({
  ...emptyApplication(),
  position: 'Developer',
  company: 'Example',
  status: 'Resume',
});

test('each Resume step validates only its supported status choices', () => {
  for (const step of Object.keys(resumeStatusOptions) as ResumeStep[]) {
    for (const value of resumeStatusOptions[step]) {
      assert.equal(resumeProgressInput.safeParse({ [step]: value }).success, true);
    }
  }

  assert.equal(resumeProgressInput.safeParse({ master: 'Uploaded' }).success, false);
  assert.equal(resumeProgressInput.safeParse({ apply: 'Interview' }).success, false);
  assert.equal(
    resumeProgressInput.safeParse({ fit: 'Assessed', sql: 'untrusted' }).success,
    false,
  );
  assert.equal(resumeProgressInput.safeParse({ master: null }).success, true);
});

test('manual statuses persist per application without changing real workflow facts', () => {
  fixture((db, filename, service) => {
    const first = service.create(input);
    const second = service.create(input);
    const applicationsBefore = db.prepare('SELECT * FROM applications ORDER BY id').all();

    assert.deepEqual(getResumeProgress(db, first.id), {});

    saveResumeProgress(db, first.id, {
      master: 'Passed',
      fit: 'Failed',
      tailored: 'In progress',
      apply: 'Applied',
    });
    assert.deepEqual(getResumeProgress(db, second.id), {});
    assert.deepEqual(
      db.prepare('SELECT * FROM applications ORDER BY id').all(),
      applicationsBefore,
    );
    assert.equal(getResumeFile(db, { slot: 'tailored', applicationId: first.id }), null);

    const reopened = openDatabase(filename);
    try {
      assert.deepEqual(getResumeProgress(reopened, first.id), {
        master: 'Passed',
        fit: 'Failed',
        tailored: 'In progress',
        apply: 'Applied',
      });
    } finally {
      reopened.close();
    }

    saveResumeProgress(db, first.id, { master: null });
    assert.equal(getResumeProgress(db, first.id).master, undefined);
    assert.equal(getResumeProgress(db, first.id).fit, 'Failed');

    db.exec(
      "CREATE TRIGGER reject_status_updates BEFORE UPDATE ON resume_progress "
        + "BEGIN SELECT RAISE(ABORT, 'simulated failure'); END",
    );
    assert.throws(() => saveResumeProgress(db, first.id, { fit: 'Passed' }));
    assert.equal(getResumeProgress(db, first.id).fit, 'Failed');

    db.prepare('DELETE FROM applications WHERE id=?').run(first.id);
    assert.equal(
      db.prepare('SELECT COUNT(*) AS count FROM resume_progress').get()?.count,
      0,
    );
    assert.throws(() => saveResumeProgress(db, first.id, { apply: 'Failed' }));
  });
});

test('version five migration preserves files, master text, application rows, and audit history', () => {
  fixture((db, filename, service) => {
    const application = service.create(input);
    const pdf = Buffer.from('%PDF-1.7');

    saveResumeFile(db, { slot: 'master' }, 'master.pdf', pdf);
    saveResumeFile(db, { slot: 'tailored', applicationId: application.id }, 'tailored.pdf', pdf);
    db.prepare('INSERT INTO base_cv VALUES(?,?,?)').run(
      'default',
      JSON.stringify({ content: 'Keep text', notes: '' }),
      application.updatedAt,
    );

    const applications = db.prepare('SELECT * FROM applications').all();
    const events = db.prepare('SELECT * FROM application_events').all();
    const files = db.prepare('SELECT * FROM resume_files ORDER BY id').all();
    const master = db.prepare('SELECT * FROM base_cv').all();

    db.exec('DROP TABLE resume_progress; PRAGMA user_version=5');

    const upgraded = openDatabase(filename);
    try {
      assert.equal(upgraded.prepare('PRAGMA user_version').get()?.user_version, 6);
      assert.deepEqual(upgraded.prepare('SELECT * FROM applications').all(), applications);
      assert.deepEqual(upgraded.prepare('SELECT * FROM application_events').all(), events);
      assert.deepEqual(
        upgraded.prepare('SELECT * FROM resume_files ORDER BY id').all(),
        files,
      );
      assert.deepEqual(upgraded.prepare('SELECT * FROM base_cv').all(), master);
      assert.deepEqual(getResumeProgress(upgraded, application.id), {});
    } finally {
      upgraded.close();
    }
  });
});

test('status pills keep native labels, color categories, and a workflow-following option', () => {
  assert.equal(resumeStatusTone('Passed'), 'positive');
  assert.equal(resumeStatusTone('Failed'), 'negative');
  assert.equal(resumeStatusTone('Assessed'), 'caution');
  assert.equal(resumeStatusTone('In progress'), 'info');
  assert.equal(resumeStatusTone('Not applied'), 'neutral');

  const markup = renderToStaticMarkup(
    <ResumeStatusControl
      step="master"
      value="Selected"
      automaticValue="Selected"
      automatic
      disabled={false}
      onChange={() => {}}
    />,
  );
  assert.ok(markup.includes('aria-label="Master resume status"'));
  assert.ok(markup.includes('status-positive'));
  assert.ok(markup.includes('Auto: Selected'));
  assert.ok(markup.includes('Passed'));
  assert.ok(markup.includes('Failed'));

  const unavailable = renderToStaticMarkup(
    <ResumeStatusControl
      step="fit"
      value="Not started"
      automaticValue="Not started"
      disabled
      unavailable
      onChange={() => {}}
    />,
  );
  assert.ok(unavailable.includes('Unavailable'));
  assert.ok(unavailable.includes('disabled'));
});

test('unconfirmed writes stay dirty even when the selection returns to the prior snapshot', () => {
  const previous = { master: 'Selected' } as const;

  assert.equal(isResumeProgressDirty(previous, previous, false), false);
  assert.equal(isResumeProgressDirty(previous, previous, true), true);
  assert.equal(isResumeProgressDirty({ master: 'Failed' }, previous, false), true);
});
