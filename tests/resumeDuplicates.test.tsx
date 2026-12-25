import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { renderToStaticMarkup } from 'react-dom/server';
import { openDatabase } from '../src/main/infrastructure/database/openDatabase';
import { ApplicationService } from '../src/main/features/applications/applicationService';
import { SqliteApplicationRepository } from '../src/main/features/applications/sqliteApplicationRepository';
import { SqliteActivityRepository } from '../src/main/features/activity/sqliteActivityRepository';
import { emptyApplication } from '../src/shared/contracts/application';
import { emptyMasterFields, type MasterFields, type SaveMasterRequest } from '../src/shared/contracts/resumeLibrary';
import {
  duplicateCleanupRequest,
  duplicateScanResult,
  type DuplicateMasterSummary,
  type DuplicateScanResult,
} from '../src/shared/contracts/resumeDuplicates';
import { getMaster, saveMaster, selectMaster } from '../src/main/features/cv/resumeLibraryRepository';
import {
  deleteUnusedDuplicateMasters,
  minimumDuplicateTextLength,
  normalizeDuplicateText,
  scanDuplicateMasters,
} from '../src/main/features/cv/resumeDuplicatesRepository';
import {
  buildDuplicateCleanupRequest,
  createDuplicateGroupReviews,
  duplicateDeletionCount,
  duplicateDeletionWarnings,
  duplicateEvidenceLabels,
  duplicateGroupBlockMessage,
  duplicateSelectionIsReady,
  type DuplicateGroupReview,
} from '../src/renderer/features/cv/models/resumeDuplicatesPresentation';
import { ResumeDuplicateDialog } from '../src/renderer/features/cv/views/ResumeDuplicateDialog';
import { ResumeLibraryPage } from '../src/renderer/features/cv/views/ResumeLibraryPage';
import type { ResumeDuplicatesPresenter } from '../src/renderer/features/cv/presenters/useResumeDuplicatesPresenter';

const pdfOne = Buffer.from('%PDF-1.7\nFictional duplicate fixture A');
const pdfTwo = Buffer.from('%PDF-1.7\nFictional duplicate fixture B');
const reviewedText = 'Fictional reviewed resume text for duplicate detection and cleanup with enough characters.';
const reviewedVariant = '  Fictional\u3000reviewed\r\nresume   text\tfor duplicate detection and cleanup with enough characters.  ';
const reviewedTextTwo = 'Alternate fictional reviewed resume text for an unrelated duplicate group fixture.';
const reviewedTextThree = 'One more fictional reviewed resume text fixture used to verify text-only detection.';

function fixture(run: (database: DatabaseSync) => void): void {
  const root = mkdtempSync(path.join(tmpdir(), 'job-companion-duplicates-'));
  const database = openDatabase(path.join(root, 'fictional.sqlite'));
  try {
    run(database);
  } finally {
    database.close();
    rmSync(root, { recursive: true, force: true });
  }
}

function application(database: DatabaseSync) {
  return new ApplicationService(new SqliteApplicationRepository(database), new SqliteActivityRepository(database))
    .create({ ...emptyApplication(), company: 'Fictional Company', position: 'Fictional Engineer', status: 'Resume' });
}

function saveWithPdf(
  database: DatabaseSync,
  fields: Partial<MasterFields>,
  bytes: Uint8Array = pdfOne,
  name = 'resume.pdf',
) {
  const request: SaveMasterRequest = {
    operationId: randomUUID(),
    id: randomUUID(),
    revision: null,
    input: { ...emptyMasterFields(), title: 'Fictional master', ...fields },
    file: { action: 'staged', token: randomUUID() },
  };
  return saveMaster(database, request, { name, bytes });
}

function saveTextOnly(database: DatabaseSync, fields: Partial<MasterFields>) {
  const request: SaveMasterRequest = {
    operationId: randomUUID(),
    id: randomUUID(),
    revision: null,
    input: { ...emptyMasterFields(), title: 'Fictional master', ...fields },
    file: { action: 'keep' },
  };
  return saveMaster(database, request);
}

function scanRequest(scan: DuplicateScanResult, ids: string[], retainedId: string) {
  const review = reviewScan(scan, ids, retainedId);
  assert.ok(review);
  const request = buildDuplicateCleanupRequest(review);
  assert.ok(request);
  return { reviews: review, request };
}

function reviewScan(scan: DuplicateScanResult, ids: string[], retainedId: string) {
  const selected = createDuplicateGroupReviews(scan).map(review => {
    const matched = review.masters.length === ids.length && review.masters.every(master => ids.includes(master.id));
    return matched ? { ...review, confirmed: true, retainedId } : review;
  });
  return selected.some(review => review.confirmed) ? selected : null;
}

function summary(overrides: Partial<DuplicateMasterSummary> = {}): DuplicateMasterSummary {
  return {
    id: randomUUID(),
    revision: 1,
    title: 'Fictional master',
    archived: false,
    updatedAt: '2026-12-21T12:00:00.000Z',
    hasText: true,
    hasLatex: false,
    hasNotes: false,
    textClass: 1,
    notesClass: 0,
    latexClass: 0,
    file: null,
    usageCount: 0,
    ...overrides,
  };
}

function fakePresenter(overrides: Partial<ResumeDuplicatesPresenter> = {}): ResumeDuplicatesPresenter {
  return {
    isOpen: true,
    step: 'results',
    isLoading: false,
    isDeleting: false,
    isBusy: false,
    hasResult: true,
    groups: [],
    error: '',
    open: async () => undefined,
    retryScan: async () => undefined,
    cancel: () => undefined,
    toggleGroup: () => undefined,
    setRetained: () => undefined,
    confirmGroups: () => undefined,
    backToResults: () => undefined,
    reviewDeletion: () => undefined,
    backToRetained: () => undefined,
    deleteDuplicates: async () => undefined,
    ...overrides,
  };
}

test('duplicate contracts reject paths, unknown fields, invalid groups, and overlapping members', () => {
  const first = { id: randomUUID(), revision: 1 };
  const second = { id: randomUUID(), revision: 2 };
  const valid = { groups: [{ members: [first, second], retainedId: first.id }] };
  assert.equal(duplicateCleanupRequest.safeParse(valid).success, true);
  assert.equal(duplicateCleanupRequest.safeParse({ ...valid, path: '/outside' }).success, false);
  assert.equal(duplicateCleanupRequest.safeParse({ groups: [] }).success, false);
  assert.equal(duplicateCleanupRequest.safeParse({ groups: [{ members: [first], retainedId: first.id }] }).success, false);
  assert.equal(duplicateCleanupRequest.safeParse({
    groups: [{ members: [first, { ...first }], retainedId: first.id }],
  }).success, false);
  assert.equal(duplicateCleanupRequest.safeParse({
    groups: [{ members: [first, second], retainedId: randomUUID() }],
  }).success, false);
  assert.equal(duplicateCleanupRequest.safeParse({
    groups: [
      { members: [first, second], retainedId: first.id },
      { members: [{ ...second, revision: 3 }, { id: randomUUID(), revision: 1 }], retainedId: second.id },
    ],
  }).success, false);
  const outputSummary = summary();
  const output = { groups: [{ evidence: ['pdf'], masters: [outputSummary, summary()] }] };
  assert.equal(duplicateScanResult.safeParse(output).success, true);
  assert.equal(duplicateScanResult.safeParse({
    groups: [{ ...output.groups[0], hash: 'not-renderer-data' }],
  }).success, false);
});

test('reviewed-text normalization applies NFKC, line endings, trim, and whitespace collapse', () => {
  assert.equal(normalizeDuplicateText('  A\u3000B\r\nC\rD\tE  '), 'A B C D E');
  assert.equal(normalizeDuplicateText(reviewedVariant), normalizeDuplicateText(reviewedText));
  assert.equal(Array.from('x'.repeat(minimumDuplicateTextLength - 1)).length < minimumDuplicateTextLength, true);
  assert.equal(Array.from('x'.repeat(minimumDuplicateTextLength)).length >= minimumDuplicateTextLength, true);
});

test('detection groups exact PDF bytes and normalized reviewed text without leaking content or hashes', () => fixture(database => {
  const app = application(database);
  const alpha = saveWithPdf(database, {
    title: 'Master Alpha',
    text: reviewedText,
    latex: '\\documentclass{article}\nFictional LaTeX source',
    notes: 'Fictional private note',
  }, pdfOne, 'alpha.pdf');
  selectMaster(database, { applicationId: app.id, masterId: alpha.id });
  const beta = saveWithPdf(database, {
    title: 'Master Beta',
    text: reviewedVariant,
  }, pdfOne, 'beta.pdf');
  database.prepare('UPDATE master_resumes SET archived=1 WHERE id=?').run(beta.id);

  // Same filename and same byte size, but different bytes, must not be grouped by metadata.
  const metadataOnly = saveWithPdf(database, { title: 'Master Alpha', text: reviewedTextTwo }, pdfTwo, 'metadata.pdf');
  database.prepare('UPDATE master_resume_files SET name=? WHERE master_id=?').run('alpha.pdf', metadataOnly.id);
  const shortA = saveTextOnly(database, { title: 'Short One', text: 'x'.repeat(minimumDuplicateTextLength - 1) });
  const shortB = saveTextOnly(database, { title: 'Short Two', text: 'x'.repeat(minimumDuplicateTextLength - 1) });
  const gamma = saveTextOnly(database, { title: 'Unrelated Gamma', text: reviewedTextThree });
  const delta = saveTextOnly(database, { title: 'Unrelated Delta', text: reviewedTextThree });

  const before = JSON.stringify(database.prepare('SELECT id,title,revision,updated_at FROM master_resumes ORDER BY id').all());
  const scan = scanDuplicateMasters(database);
  assert.equal(JSON.stringify(database.prepare('SELECT id,title,revision,updated_at FROM master_resumes ORDER BY id').all()), before);
  duplicateScanResult.parse(scan);

  const alphaGroup = scan.groups.find(group => group.masters.some(master => master.id === alpha.id));
  assert.ok(alphaGroup);
  assert.deepEqual(alphaGroup.masters.map(master => master.id).sort(), [alpha.id, beta.id].sort());
  assert.deepEqual(alphaGroup.evidence, ['pdf', 'text']);
  assert.equal(alphaGroup.masters.find(master => master.id === alpha.id)?.archived, false);
  assert.equal(alphaGroup.masters.find(master => master.id === beta.id)?.archived, true);
  assert.equal(alphaGroup.masters.find(master => master.id === alpha.id)?.usageCount, 1);
  assert.equal(alphaGroup.masters.find(master => master.id === beta.id)?.usageCount, 0);
  assert.equal(metadataOnly.id === alpha.id, false);
  assert.equal(shortA.id === shortB.id, false);
  assert.equal(scan.groups.some(group => group.masters.some(master => master.id === metadataOnly.id)), false);
  assert.equal(scan.groups.some(group => group.masters.some(master => master.id === shortA.id)), false);
  assert.ok(scan.groups.some(group => {
    const ids = group.masters.map(master => master.id);
    return ids.includes(gamma.id) && ids.includes(delta.id) && group.evidence.includes('text');
  }));

  const serialized = JSON.stringify(scan);
  for (const secret of [reviewedText, reviewedTextTwo, reviewedTextThree, 'Fictional private note', 'Fictional LaTeX source', 'Fictional duplicate fixture']) {
    assert.equal(serialized.includes(secret), false);
  }
  for (const group of scan.groups) {
    for (const master of group.masters) {
      assert.deepEqual(Object.keys(master).sort(), [
        'archived', 'file', 'hasLatex', 'hasNotes', 'hasText', 'id', 'latexClass',
        'notesClass', 'revision', 'textClass', 'title', 'updatedAt', 'usageCount',
      ].sort());
      if (master.file) assert.deepEqual(Object.keys(master.file).sort(), ['name', 'size', 'updatedAt']);
    }
  }
}));

test('connected duplicate evidence merges masters into one group without overlapping selections', () => fixture(database => {
  const first = saveWithPdf(database, { title: 'Bridge First', text: reviewedText }, pdfOne, 'one.pdf');
  const bridge = saveWithPdf(database, { title: 'Bridge Middle', text: reviewedTextTwo }, pdfOne, 'two.pdf');
  const last = saveTextOnly(database, { title: 'Bridge Last', text: reviewedTextTwo });
  const scan = scanDuplicateMasters(database);
  assert.equal(scan.groups.length, 1);
  const group = scan.groups[0];
  assert.ok(group);
  assert.deepEqual(group.masters.map(master => master.id).sort(), [first.id, bridge.id, last.id].sort());
  assert.deepEqual(group.evidence, ['pdf', 'text']);
}));

test('cleanup deletes only unused non-retained duplicates and preserves the retained master and links', () => fixture(database => {
  const app = application(database);
  const retained = saveWithPdf(database, {
    title: 'Retain Alpha',
    text: reviewedText,
    latex: '\\documentclass{article}\nRetained fictional source',
    notes: 'Retained fictional note',
  }, pdfOne, 'alpha.pdf');
  const removed = saveWithPdf(database, {
    title: 'Delete Beta',
    text: reviewedText,
    notes: 'Removed fictional note',
  }, pdfOne, 'beta.pdf');
  database.prepare('UPDATE master_resumes SET archived=1 WHERE id=?').run(removed.id);
  selectMaster(database, { applicationId: app.id, masterId: retained.id });

  const unrelatedOne = saveTextOnly(database, { title: 'Unrelated Gamma', text: reviewedTextTwo });
  const unrelatedTwo = saveTextOnly(database, { title: 'Unrelated Delta', text: reviewedTextTwo });

  const scan = scanDuplicateMasters(database);
  const { request } = scanRequest(scan, [retained.id, removed.id], retained.id);
  const retainedBefore = getMaster(database, retained.id);
  const applicationsBefore = database.prepare('SELECT * FROM applications ORDER BY id').all();
  const eventsBefore = database.prepare('SELECT * FROM application_events ORDER BY id').all();
  const unrelatedBefore = getMaster(database, unrelatedOne.id);

  const result = deleteUnusedDuplicateMasters(database, request);
  assert.deepEqual(result, { deletedCount: 1, retainedCount: 1 });
  assert.deepEqual(getMaster(database, retained.id), retainedBefore);
  assert.deepEqual(getMaster(database, unrelatedOne.id), unrelatedBefore);
  assert.equal(getMaster(database, unrelatedTwo.id).title, 'Unrelated Delta');
  assert.throws(() => getMaster(database, removed.id));
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM master_resume_files WHERE master_id=?').get(removed.id)?.count, 0);
  const retainedFile = database.prepare('SELECT content FROM master_resume_files WHERE master_id=?').get(retained.id);
  assert.deepEqual(Buffer.from(retainedFile?.content as Uint8Array), pdfOne);
  assert.deepEqual(database.prepare('SELECT * FROM applications ORDER BY id').all(), applicationsBefore);
  assert.deepEqual(database.prepare('SELECT * FROM application_events ORDER BY id').all(), eventsBefore);
  assert.deepEqual(
    database.prepare('SELECT application_id,master_id FROM application_master_resumes').all().map(row => ({ ...row })),
    [{ application_id: app.id, master_id: retained.id }],
  );
  assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
  const remaining = scanDuplicateMasters(database);
  assert.equal(remaining.groups.length, 1);
  assert.deepEqual(remaining.groups[0]?.masters.map(master => master.id).sort(), [unrelatedOne.id, unrelatedTwo.id].sort());
}));

test('used non-retained masters block cleanup and selecting an in-use master as retained allows deleting another', () => fixture(database => {
  const app = application(database);
  const first = saveWithPdf(database, { title: 'Used Retained', text: reviewedText }, pdfOne, 'used.pdf');
  const second = saveWithPdf(database, { title: 'Used Duplicate', text: reviewedText }, pdfOne, 'used-two.pdf');
  selectMaster(database, { applicationId: app.id, masterId: second.id });

  const blockedScan = scanDuplicateMasters(database);
  const blockedReviews = reviewScan(blockedScan, [first.id, second.id], first.id);
  assert.ok(blockedReviews);
  assert.equal(buildDuplicateCleanupRequest(blockedReviews), null);
  const blockedGroup = blockedScan.groups[0];
  assert.ok(blockedGroup);
  const blockedRequest = {
    groups: [{
      members: blockedGroup.masters.map(master => ({ id: master.id, revision: master.revision })),
      retainedId: first.id,
    }],
  };
  assert.throws(() => deleteUnusedDuplicateMasters(database, blockedRequest), /used by an application/i);
  assert.equal(getMaster(database, first.id).id, first.id);
  assert.equal(getMaster(database, second.id).id, second.id);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM master_resume_files').get()?.count, 2);

  const allowed = scanRequest(blockedScan, [first.id, second.id], second.id);
  const result = deleteUnusedDuplicateMasters(database, allowed.request);
  assert.deepEqual(result, { deletedCount: 1, retainedCount: 1 });
  assert.throws(() => getMaster(database, first.id));
  assert.equal(getMaster(database, second.id).id, second.id);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM application_master_resumes').get()?.count, 1);
}));

test('cleanup rejects stale revisions, changed groups, and partially selected groups without deleting rows', () => fixture(database => {
  const first = saveWithPdf(database, { title: 'Stale First', text: reviewedText }, pdfOne, 'stale-one.pdf');
  const second = saveWithPdf(database, { title: 'Stale Second', text: reviewedText }, pdfOne, 'stale-two.pdf');
  const initial = scanDuplicateMasters(database);
  const selected = scanRequest(initial, [first.id, second.id], first.id);

  const third = saveTextOnly(database, { title: 'Stale Third', text: reviewedText });
  assert.throws(() => deleteUnusedDuplicateMasters(database, selected.request), /changed/i);
  for (const id of [first.id, second.id, third.id]) assert.equal(getMaster(database, id).id, id);

  const grown = scanDuplicateMasters(database);
  const partialRequest = {
    groups: [{
      members: [
        { id: first.id, revision: getMaster(database, first.id).revision },
        { id: second.id, revision: getMaster(database, second.id).revision },
      ],
      retainedId: first.id,
    }],
  };
  assert.equal(grown.groups.length, 1);
  assert.throws(() => deleteUnusedDuplicateMasters(database, partialRequest), /changed/i);

  const full = scanRequest(grown, [first.id, second.id, third.id], first.id);
  const current = getMaster(database, first.id);
  saveMaster(database, {
    operationId: randomUUID(),
    id: current.id,
    revision: current.revision,
    input: { ...emptyMasterFields(), title: 'Renamed after scan', focus: current.focus, latex: current.latex, text: current.text, notes: current.notes },
    file: { action: 'keep' },
  });
  assert.throws(() => deleteUnusedDuplicateMasters(database, full.request), /changed/i);
  assert.equal(getMaster(database, first.id).title, 'Renamed after scan');
  for (const id of [second.id, third.id]) assert.equal(getMaster(database, id).id, id);
}));

test('a failed duplicate delete rolls back earlier deletions and their cascaded PDF rows', () => fixture(database => {
  const first = saveWithPdf(database, { title: 'Delete Alpha' }, pdfOne, 'alpha.pdf');
  const retained = saveWithPdf(database, { title: 'Retain Beta' }, pdfOne, 'beta.pdf');
  const blocked = saveWithPdf(database, { title: 'Delete Zulu' }, pdfOne, 'zulu.pdf');
  database.prepare('UPDATE master_resumes SET updated_at=?').run('2026-12-21T12:00:00.000Z');
  const scan = scanDuplicateMasters(database);
  const { request } = scanRequest(scan, [first.id, retained.id, blocked.id], retained.id);
  database.exec(`CREATE TRIGGER reject_blocked_duplicate_delete BEFORE DELETE ON master_resumes
    WHEN old.id='${blocked.id}' BEGIN SELECT RAISE(ABORT,'fictional failure'); END`);

  assert.throws(() => deleteUnusedDuplicateMasters(database, request));
  for (const id of [first.id, retained.id, blocked.id]) assert.equal(getMaster(database, id).id, id);
  assert.equal(database.prepare('SELECT COUNT(*) AS count FROM master_resume_files').get()?.count, 3);
  assert.deepEqual(database.prepare('PRAGMA foreign_key_check').all(), []);
}));

test('duplicate presentation helpers compute block messages, selection requests, and content-loss warnings', () => {
  const retained = summary({
    title: 'Retained Title',
    archived: true,
    hasText: true,
    textClass: 1,
    hasNotes: false,
    notesClass: 0,
    hasLatex: false,
    latexClass: 0,
    usageCount: 1,
  });
  const duplicate = summary({
    title: 'Duplicate Title',
    hasText: true,
    textClass: 2,
    hasNotes: true,
    notesClass: 1,
    hasLatex: true,
    latexClass: 1,
    usageCount: 0,
    file: { name: 'duplicate.pdf', size: 2048, updatedAt: '2026-12-21T12:00:00.000Z' },
  });
  const review: DuplicateGroupReview = {
    key: 'fixture-group',
    evidence: ['pdf', 'text'],
    masters: [retained, duplicate],
    confirmed: true,
    retainedId: retained.id,
  };
  assert.deepEqual(duplicateEvidenceLabels(review.evidence), ['Identical PDF content', 'Identical reviewed text']);
  assert.equal(duplicateDeletionCount([review]), 1);
  assert.equal(duplicateSelectionIsReady([review]), true);
  assert.equal(duplicateGroupBlockMessage(review), '');
  assert.deepEqual(buildDuplicateCleanupRequest([review]), {
    groups: [{
      members: [
        { id: retained.id, revision: retained.revision },
        { id: duplicate.id, revision: duplicate.revision },
      ],
      retainedId: retained.id,
    }],
  });
  const warnings = duplicateDeletionWarnings(review);
  assert.ok(warnings.some(warning => warning.includes('archived')));
  assert.ok(warnings.some(warning => warning.includes('reviewed text')));
  assert.ok(warnings.some(warning => warning.includes('notes')));
  assert.ok(warnings.some(warning => warning.includes('LaTeX source')));

  const identical = { ...duplicate, textClass: retained.textClass, notesClass: retained.notesClass, latexClass: retained.latexClass };
  const identicalReview = { ...review, masters: [retained, identical] };
  assert.equal(duplicateDeletionWarnings(identicalReview).some(warning => warning.includes('Deleting')), false);

  const usedReview: DuplicateGroupReview = {
    key: 'used-group',
    evidence: ['pdf'],
    masters: [
      summary({ title: 'Used Duplicate', usageCount: 2 }),
      summary({ title: 'Unused Retained', usageCount: 0 }),
    ],
    confirmed: true,
    retainedId: null,
  };
  assert.equal(duplicateSelectionIsReady([usedReview]), false);
  usedReview.retainedId = usedReview.masters[1]?.id ?? null;
  assert.ok(duplicateGroupBlockMessage(usedReview).includes('Non-retained masters used by applications cannot be deleted'));
  assert.equal(duplicateSelectionIsReady([usedReview]), false);
  assert.equal(buildDuplicateCleanupRequest([usedReview]), null);
  usedReview.retainedId = usedReview.masters[0]?.id ?? null;
  assert.equal(duplicateSelectionIsReady([usedReview]), true);
  assert.equal(duplicateGroupBlockMessage(usedReview), '');

  const allUsed: DuplicateGroupReview = {
    key: 'all-used',
    evidence: ['text'],
    masters: [summary({ usageCount: 1 }), summary({ usageCount: 2 })],
    confirmed: true,
    retainedId: null,
  };
  allUsed.retainedId = allUsed.masters[0]?.id ?? null;
  assert.ok(duplicateGroupBlockMessage(allUsed).includes('Every master in this group is used'));
});

test('duplicate dialog renders required metadata, selection steps, and final warnings', () => {
  const active = summary({
    title: 'Active Alpha',
    archived: false,
    updatedAt: '2026-12-21T12:00:00.000Z',
    hasText: true,
    hasLatex: false,
    usageCount: 2,
    file: { name: 'alpha.pdf', size: 2048, updatedAt: '2026-12-21T12:00:00.000Z' },
  });
  const archived = summary({
    title: 'Archived Beta',
    archived: true,
    updatedAt: '2026-12-20T12:00:00.000Z',
    hasText: false,
    hasLatex: true,
    hasNotes: true,
    textClass: 0,
    notesClass: 1,
    latexClass: 1,
    usageCount: 0,
    file: null,
  });
  const resultsReview: DuplicateGroupReview = {
    key: 'group-results',
    evidence: ['pdf', 'text'],
    masters: [active, archived],
    confirmed: false,
    retainedId: null,
  };
  const resultsMarkup = renderToStaticMarkup(
    <ResumeDuplicateDialog presenter={fakePresenter({ groups: [resultsReview] })} />,
  );
  for (const expected of [
    'Duplicate master resumes', 'Identical PDF content', 'Identical reviewed text',
    'Confirm duplicate group 1 (2 masters)', 'Active Alpha', 'Archived Beta', 'Active', 'Archived',
    'Updated 21 Dec 2026', 'alpha.pdf', 'No PDF attached', '2 KiB', 'Reviewed text available',
    'No reviewed text', 'LaTeX saved', 'No LaTeX', 'Used in 2 apps', 'Used in 0 apps',
  ]) {
    assert.ok(resultsMarkup.includes(expected), expected);
  }
  assert.ok(resultsMarkup.includes('Detect duplicates') === false);

  const retainedStepReview: DuplicateGroupReview = {
    key: 'group-retain',
    evidence: ['pdf'],
    masters: [
      summary({ title: 'Used Duplicate', usageCount: 2 }),
      summary({ title: 'Unused Candidate', usageCount: 0 }),
    ],
    confirmed: true,
    retainedId: null,
  };
  retainedStepReview.retainedId = retainedStepReview.masters[1]?.id ?? null;
  const blockedMarkup = renderToStaticMarkup(
    <ResumeDuplicateDialog presenter={fakePresenter({ step: 'retained', groups: [retainedStepReview] })} />,
  );
  assert.ok(blockedMarkup.includes('Choose one master to retain'));
  assert.ok(blockedMarkup.includes('Non-retained masters used by applications cannot be deleted'));
  assert.ok(blockedMarkup.includes('Review deletion summary'));

  const validRetainReview = { ...retainedStepReview, retainedId: retainedStepReview.masters[0]?.id ?? null };
  const allowedMarkup = renderToStaticMarkup(
    <ResumeDuplicateDialog presenter={fakePresenter({ step: 'retained', groups: [validRetainReview] })} />,
  );
  assert.equal(allowedMarkup.includes('Non-retained masters used by applications cannot be deleted'), false);
  assert.ok(allowedMarkup.includes('Final confirmation will delete 1 unused non-retained master in this group.'));

  const archivedRetained = summary({ title: 'Keep Archived', archived: true, hasText: true, textClass: 1 });
  const riskyDuplicate = summary({
    title: 'Delete Risky',
    hasText: true,
    textClass: 2,
    hasNotes: true,
    notesClass: 1,
    hasLatex: true,
    latexClass: 1,
  });
  const confirmReview: DuplicateGroupReview = {
    key: 'group-confirm',
    evidence: ['pdf'],
    masters: [archivedRetained, riskyDuplicate],
    confirmed: true,
    retainedId: archivedRetained.id,
  };
  const confirmMarkup = renderToStaticMarkup(
    <ResumeDuplicateDialog presenter={fakePresenter({ step: 'confirm', groups: [confirmReview] })} />,
  );
  for (const expected of [
    'Confirm duplicate cleanup', 'keep “Keep Archived” (archived)', 'Delete “Delete Risky”',
    'Warnings', 'Retained master “Keep Archived” is archived', 'reviewed text', 'notes', 'LaTeX source',
    'Delete 1 duplicate master',
  ]) {
    assert.ok(confirmMarkup.includes(expected), expected);
  }
});

test('resume library header exposes Detect duplicates beside Refresh library and Add master resume', () => {
  const markup = renderToStaticMarkup(
    <ResumeLibraryPage isDisabled={false} onGuardChange={() => undefined} />,
  );
  assert.ok(markup.includes('Refresh library'));
  assert.ok(markup.includes('Detect duplicates'));
  assert.ok(markup.includes('Add master resume'));
  assert.ok(markup.indexOf('Refresh library') < markup.indexOf('Detect duplicates'));
  assert.ok(markup.indexOf('Detect duplicates') < markup.indexOf('Add master resume'));
});

test('duplicate selection controls retain horizontal labels and native control dimensions', () => {
  // Source-level guard only; actual CSS cascade, focus, and pointer behavior need Electron verification.
  const css = readFileSync(path.join(process.cwd(), 'src/renderer/features/cv/views/resumeLibrary.css'), 'utf8');
  const confirm = css.match(/\.duplicate-resume-dialog \.duplicate-group-confirm\s*\{([^}]+)\}/)?.[1] ?? '';
  assert.match(confirm, /flex-direction:\s*row\s*;/);
  assert.match(confirm, /align-items:\s*flex-start\s*;/);
  assert.match(confirm, /min-height:\s*24px\s*;/);
  const retain = css.match(/\.duplicate-master-option\s*\{([^}]+)\}/)?.[1] ?? '';
  assert.match(retain, /flex-direction:\s*row\s*;/);
  const controls = css.match(/\.duplicate-resume-dialog input\[type="checkbox"\],\s*\.duplicate-resume-dialog input\[type="radio"\]\s*\{([^}]+)\}/)?.[1] ?? '';
  for (const rule of [/width:\s*18px\s*;/, /height:\s*18px\s*;/, /flex:\s*0 0 18px\s*;/, /padding:\s*0\s*;/]) assert.match(controls, rule);
});

test('group checkboxes stay inside clickable labels and only selected groups enable confirmation', () => {
  const first: DuplicateGroupReview = {
    key: 'checkbox-one', evidence: ['pdf'], masters: [summary(), summary()], confirmed: false, retainedId: null,
  };
  const second: DuplicateGroupReview = {
    key: 'checkbox-two', evidence: ['text'], masters: [summary(), summary()], confirmed: false, retainedId: null,
  };
  const initial = renderToStaticMarkup(<ResumeDuplicateDialog presenter={fakePresenter({ groups: [first, second] })} />);
  assert.match(initial, /<label class="duplicate-group-confirm"><input type="checkbox"\/><span>Confirm duplicate group 1 \(2 masters\)<\/span><\/label>/);
  assert.match(initial, /<label class="duplicate-group-confirm"><input type="checkbox"\/><span>Confirm duplicate group 2 \(2 masters\)<\/span><\/label>/);
  assert.match(initial, /<button[^>]*disabled=""[^>]*>Confirm selected groups<\/button>/);
  const selected = renderToStaticMarkup(<ResumeDuplicateDialog presenter={fakePresenter({ groups: [{ ...first, confirmed: true }, second] })} />);
  assert.equal((selected.match(/checked=""/g) ?? []).length, 1);
  assert.doesNotMatch(selected, /<button[^>]*disabled=""[^>]*>Confirm selected groups<\/button>/);
  const disabled = renderToStaticMarkup(<ResumeDuplicateDialog presenter={fakePresenter({ groups: [first, second], isBusy: true })} />);
  assert.equal((disabled.match(/type="checkbox" disabled=""/g) ?? []).length, 2);
});

test('duplicate-master usage sits in the heading before metadata in results and retained selection', () => {
  const zero = summary({ title: 'Unused fictional master', usageCount: 0 });
  const one = summary({ title: 'Used fictional master', usageCount: 1 });
  const group: DuplicateGroupReview = {
    key: 'usage-position', evidence: ['pdf'], masters: [zero, one], confirmed: true, retainedId: one.id,
  };
  for (const step of ['results', 'retained'] as const) {
    const markup = renderToStaticMarkup(<ResumeDuplicateDialog presenter={fakePresenter({ step, groups: [group] })} />);
    const details = markup.split('<span class="duplicate-master-details">').slice(1);
    assert.equal(details.length, 2);
    for (const row of details) {
      const heading = row.indexOf('<span class="duplicate-master-heading">');
      const usage = row.indexOf('<span class="duplicate-usage">');
      const metadata = row.indexOf('<span class="duplicate-master-meta">');
      const pills = row.indexOf('<span class="duplicate-master-pills">');
      assert.ok(heading >= 0 && heading < usage && usage < metadata && metadata < pills);
      assert.equal((row.match(/class="duplicate-usage"/g) ?? []).length, 1);
    }
    assert.ok(markup.includes('Used in 0 apps'));
    assert.ok(markup.includes('Used in 1 app'));
  }
});

test('duplicate-master heading keeps usage trailing and permits wrapping on narrow screens', () => {
  // Source-level guard, not a computed layout or visual test.
  const css = readFileSync(path.join(process.cwd(), 'src/renderer/features/cv/views/resumeLibrary.css'), 'utf8');
  const heading = css.match(/\.duplicate-master-heading\s*\{([^}]+)\}/)?.[1] ?? '';
  assert.match(heading, /display:\s*flex\s*;/);
  assert.match(heading, /flex-wrap:\s*wrap\s*;/);
  assert.match(heading, /justify-content:\s*space-between\s*;/);
  const usage = css.match(/\.duplicate-usage\s*\{([^}]+)\}/)?.[1] ?? '';
  assert.match(usage, /margin-inline-start:\s*auto\s*;/);
  assert.match(usage, /text-align:\s*end\s*;/);
  assert.match(usage, /max-width:\s*100%\s*;/);
});
