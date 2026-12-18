import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { CvService } from '../src/main/features/cv/cvService';
import { SqliteCvRepository } from '../src/main/features/cv/sqliteCvRepository';
import { openDatabase } from '../src/main/infrastructure/database/openDatabase';
import {
  baseCvInput,
  cvDraftInput,
  emptyBaseCv,
  emptyCvDraft,
} from '../src/shared/contracts/cv';
import { emptyApplication } from '../src/shared/contracts/application';

test('CV schemas enforce limits and retain multiline Unicode content', () => {
  const baseCv = {
    ...emptyBaseCv(),
    content: 'Kinh nghiệm\nPhát triển phần mềm.',
  };
  assert.equal(baseCvInput.parse(baseCv).content, baseCv.content);

  assert.equal(cvDraftInput.safeParse(emptyCvDraft()).success, false);
  assert.equal(cvDraftInput.parse(emptyCvDraft({
    title: 'Backend Engineer',
    content: 'Phát triển API\nDuy trì dịch vụ.',
  })).content, 'Phát triển API\nDuy trì dịch vụ.');
});

test('Resume and per-application drafts persist and cascade with their application', () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-cv-test-'));
  const filename = path.join(directory, 'applications.sqlite');
  let database: DatabaseSync | undefined;

  try {
    database = openDatabase(filename);
    const applicationRepository = new SqliteApplicationRepository(database);
    const activityRepository = new SqliteActivityRepository(database);
    const applicationService = new ApplicationService(applicationRepository, activityRepository);
    let timestamp = 0;
    const cvRepository = new SqliteCvRepository(database);
    const cvService = new CvService(applicationRepository, cvRepository, {
      now: () => new Date(Date.UTC(2026, 0, 1, 0, 0, timestamp++)).toISOString(),
    });
    const application = applicationService.create({
      ...emptyApplication(),
      position: 'Backend Engineer',
      company: 'Example Company',
    });

    assert.equal(cvService.getBaseCv(), null);
    const baseCv = cvService.saveBaseCv({
      ...emptyBaseCv(),
      content: 'Thiết kế API\nVận hành dịch vụ.',
    });
    assert.equal(cvService.getBaseCv()?.content, baseCv.content);

    const draftInput = emptyCvDraft({
      title: 'Backend CV',
      targetRole: application.position,
      language: 'English',
      content: 'Tailored content\nKỹ năng thiết kế API.',
    });
    const createdDraft = cvService.saveDraft(application.id, draftInput);
    const updatedDraft = cvService.saveDraft(application.id, {
      ...draftInput,
      notes: 'Updated notes',
    });
    assert.equal(updatedDraft.notes, 'Updated notes');
    assert.equal(updatedDraft.createdAt, createdDraft.createdAt);
    assert.equal(cvService.getDraft(application.id)?.content, draftInput.content);

    applicationService.remove(application.id);
    assert.equal(cvRepository.findDraft(application.id), null);
  } finally {
    database?.close();
    rmSync(directory, { recursive: true, force: true });
  }
});