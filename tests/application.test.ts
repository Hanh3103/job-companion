import './developmentApplications.test';
import './startupFailure.test';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applicationInput, emptyApplication } from '../src/shared/contracts/application';
import './applicationService.test';
import './sessionSecurity.test';
import './applicationRepository.test';
import './applicationPipeline.test';
import './applicationActions.test';
import './applicationViews.test';
import './interviewTime.test';
import './interviewLayout.test';
import './activityStorage.test';
import './dashboard.test';
import './activityViews.test';
import './cv.test';
import './legacyBaseCvMigration.test';

function validApplication() {
  return { ...emptyApplication(), position: 'Nhân viên đấu thầu', company: 'Công ty mẫu' };
}

test('minimal application preserves Unicode and Saved default', () => {
  const result = applicationInput.parse(validApplication());
  assert.equal(result.status, 'Backlog');
  assert.equal(result.position, 'Nhân viên đấu thầu');
});

test('whitespace-only required fields are rejected', () => {
  assert.equal(applicationInput.safeParse({ ...validApplication(), position: '   ' }).success, false);
});

test('optional values may be empty', () => {
  assert.equal(applicationInput.safeParse(validApplication()).success, true);
});

test('invalid dates rejected; leap day and past deadlines accepted', () => {
  assert.equal(applicationInput.safeParse({ ...validApplication(), deadline: '2026-02-30' }).success, false);
  assert.equal(applicationInput.safeParse({ ...validApplication(), deadline: '2024-02-29' }).success, true);
});

test('URL schemes and embedded credentials rejected', () => {
  const rejectedLinks = [
    'http://example.com',
    'javascript:alert(1)',
    'file:///x',
    'https://user:pass@example.com',
  ];
  for (const applicationLink of rejectedLinks) {
    assert.equal(applicationInput.safeParse({ ...validApplication(), applicationLink }).success, false);
  }
  assert.equal(applicationInput.safeParse({
    ...validApplication(), applicationLink: 'https://example.com/job/1',
  }).success, true);
});

test('required language multi-select is preserved', () => {
  const result = applicationInput.parse({
    ...validApplication(), requiredLanguages: ['Vietnamese', 'English'],
  });
  assert.deepEqual(result.requiredLanguages, ['Vietnamese', 'English']);
});

test('duplicate languages and unknown properties are rejected', () => {
  assert.equal(applicationInput.safeParse({
    ...validApplication(), requiredLanguages: ['English', 'English'],
  }).success, false);
  assert.equal(applicationInput.safeParse({
    ...validApplication(), sql: 'DROP TABLE applications',
  }).success, false);
});

test('long fields are rejected without truncating', () => {
  assert.equal(applicationInput.safeParse({ ...validApplication(), position: 'x'.repeat(201) }).success, false);
});

import './pipelineMigration.test';
import './mergedSchemaMigration.test';


import './resumeFiles.test';

import './resumeProgress.test';

import './resumeLibrary.test';

import './resumeImport.test';
import './libraryPdfFiles.test';
import './resumeDuplicates.test';

import './aiSettings.test';
import './journal.test';
import './journalWeeklyPositionViews.test';
