import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  maxPdfImportBytes,
  maxReviewedResumeCharacters,
  pdfImportDraft,
  pdfImportRequest,
  pdfImportWorkerResponse,
} from '../src/shared/contracts/resumeImport';
import { PdfImportError } from '../src/main/features/cv/pdfImportError';
import { readPdfImportFile, validatePdfImportBytes } from '../src/main/features/cv/pdfImportFile';
import { sanitizeResumeText } from '../src/main/features/cv/sanitizeResumeText';
import {
  extractSanitizedPdfText,
  joinPdfTextItems,
  type PdfTextLoadingTask,
} from '../src/main/features/cv/pdfTextExtraction';
import { matchesPdfImportTarget } from '../src/renderer/features/cv/models/pdfImportTarget';
import { masterEditorIsDirty, type MasterEditorState } from '../src/renderer/features/cv/presenters/useResumeLibraryPresenter';
import { emptyMasterFields } from '../src/shared/contracts/resumeLibrary';

function reason(expected: PdfImportError['reason']): (error: unknown) => boolean {
  return error => error instanceof PdfImportError && error.reason === expected;
}

function documentFixture(options: { text?: string; info?: unknown; pages?: number; cleanupFails?: boolean } = {}) {
  const state = { destroyed: 0, pagesRead: 0, pagesCleaned: 0 };
  const task: PdfTextLoadingTask = {
    promise: Promise.resolve({
      numPages: options.pages ?? 1,
      getMetadata: async () => ({ info: options.info === undefined ? { EncryptFilterName: null } : options.info }),
      getPage: async () => {
        state.pagesRead += 1;
        return {
          getTextContent: async () => ({ items: [{ str: options.text ?? 'Fictional experience in software delivery and testing.', hasEOL: true }] }),
          cleanup: () => { state.pagesCleaned += 1; },
        };
      },
    }),
    destroy: async () => {
      state.destroyed += 1;
      if (options.cleanupFails) throw new Error('Fictional cleanup failure');
    },
  };
  return { task, state };
}

test('PDF import accepts no renderer path, URL, bytes, or unknown fields', () => {
  assert.equal(pdfImportRequest.safeParse(undefined).success, true);
  for (const payload of [{ path: '/fictional/resume.pdf' }, { url: 'https://example.invalid/resume.pdf' }, { bytes: [1, 2] }, {}]) {
    assert.equal(pdfImportRequest.safeParse(payload).success, false);
  }
});

test('common personal details use labeled placeholders while Unicode skills remain', () => {
  const result = sanitizeResumeText([
    'Fictional Example — Kỹ năng: đấu thầu, kiểm thử',
    'resume@example.invalid',
    '+1 (202) 555-0100',
    'https://www.linkedin.com/in/fictional-example',
    'portfolio.example.invalid/work',
    'Address: 12 Example Road, Exampletown',
    'Passport: AB1234567',
    'SSN: 000-00-0000',
  ].join('\n'));
  for (const value of ['resume@example.invalid', '555-0100', 'linkedin.com', 'portfolio.example.invalid', '12 Example Road', 'AB1234567', '000-00-0000']) {
    assert.equal(result.text.includes(value), false);
  }
  for (const kind of ['EMAIL', 'PHONE', 'URL', 'ADDRESS', 'ID']) assert.ok(result.text.includes('[REDACTED ' + kind + ']'));
  assert.ok(result.text.includes('Kỹ năng: đấu thầu, kiểm thử'));
  assert.ok(result.text.includes('Fictional Example'));
  assert.equal(result.redactions.email, 1);
  assert.equal(result.redactions.url, 2);
});

test('adjacent phone numbers are not retained when a numeric run exceeds 15 digits', () => {
  for (const text of ['2025550100 3035550101', '(202) 555-0100 (303) 555-0101']) {
    const result = sanitizeResumeText(text);
    assert.equal(result.text.includes('555-010'), false);
    assert.equal(result.text.includes('2025550100'), false);
    assert.equal(result.text.includes('3035550101'), false);
    assert.ok(result.redactions.phone > 0);
  }
  assert.equal(sanitizeResumeText('Experience 2020-2024; 5 projects').text, 'Experience 2020-2024; 5 projects');
});

test('normalization handles full-width email characters and zero-width separators', () => {
  const result = sanitizeResumeText('ｒｅｓｕｍｅ＠ｅｘａｍｐｌｅ．ｉｎｖａｌｉｄ\nre\u200Bsume@example.invalid');
  assert.equal(result.redactions.email, 2);
  assert.equal(result.text.includes('@'), false);
});

test('contiguous PDF glyph items are joined before redaction', () => {
  const text = joinPdfTextItems([
    { str: 'resume@', transform: [1, 0, 0, 1, 0, 10], width: 7 },
    { str: 'example.invalid', transform: [1, 0, 0, 1, 7, 10], width: 15, hasEOL: true },
    { type: 'beginMarkedContent' },
    { str: 'Kỹ năng', transform: [1, 0, 0, 1, 0, 0], width: 10 },
  ]);
  const result = sanitizeResumeText(text);
  assert.equal(result.redactions.email, 1);
  assert.ok(result.text.includes('Kỹ năng'));
});

test('sanitized and raw size limits reject rather than truncate', () => {
  assert.throws(() => sanitizeResumeText('x'.repeat(maxReviewedResumeCharacters + 1)), reason('TOO_LARGE'));
  assert.throws(() => sanitizeResumeText('x'.repeat(250001)), reason('TOO_LARGE'));
  assert.equal(sanitizeResumeText('x'.repeat(maxReviewedResumeCharacters)).text.length, maxReviewedResumeCharacters);
});

test('extraction returns only validated sanitized draft data and closes resources', async () => {
  const fixture = documentFixture({ text: 'Fictional reviewed skills\nresume@example.invalid' });
  const result = await extractSanitizedPdfText(fixture.task);
  assert.equal(pdfImportDraft.safeParse(result).success, true);
  assert.equal(result.text.includes('resume@example.invalid'), false);
  assert.equal(result.redactions.email, 1);
  assert.deepEqual(result.warnings, ['LOW_TEXT']);
  assert.deepEqual(fixture.state, { destroyed: 1, pagesRead: 1, pagesCleaned: 1 });
  assert.equal(pdfImportWorkerResponse.safeParse({ ok: true, data: { ...result, rawText: 'not allowed' } }).success, false);
  assert.equal(pdfImportWorkerResponse.safeParse({ ok: false, reason: 'FAILED', message: 'not allowed' }).success, false);
});

test('encrypted metadata rejects even when no password was requested', async () => {
  const fixture = documentFixture({ info: { EncryptFilterName: 'Standard' } });
  await assert.rejects(extractSanitizedPdfText(fixture.task), reason('ENCRYPTED'));
  assert.equal(fixture.state.destroyed, 1);
  assert.equal(fixture.state.pagesRead, 0);
});

test('unknown encryption metadata fails closed', async () => {
  const fixture = documentFixture({ info: {} });
  await assert.rejects(extractSanitizedPdfText(fixture.task), reason('INVALID_PDF'));
  assert.equal(fixture.state.destroyed, 1);
});

test('password failure remains encrypted if cleanup also fails', async () => {
  let destroyed = 0;
  const task: PdfTextLoadingTask = {
    promise: Promise.reject(new PdfImportError('ENCRYPTED')),
    destroy: async () => { destroyed += 1; throw new Error('Fictional cleanup failure'); },
  };
  await assert.rejects(extractSanitizedPdfText(task), reason('ENCRYPTED'));
  assert.equal(destroyed, 1);
});

test('scanned or image-only PDFs do not replace the draft with empty text', async () => {
  const fixture = documentFixture({ text: ' \n ' });
  await assert.rejects(extractSanitizedPdfText(fixture.task), reason('NO_TEXT'));
  assert.equal(fixture.state.pagesCleaned, 1);
  assert.equal(fixture.state.destroyed, 1);
});

test('page and text bounds clean up without returning partial output', async () => {
  const manyPages = documentFixture({ pages: 51 });
  await assert.rejects(extractSanitizedPdfText(manyPages.task), reason('TOO_MANY_PAGES'));
  assert.equal(manyPages.state.pagesRead, 0);
  assert.equal(manyPages.state.destroyed, 1);
  const longText = documentFixture({ text: 'x'.repeat(60001) });
  await assert.rejects(extractSanitizedPdfText(longText.task), reason('TOO_LARGE'));
  assert.equal(longText.state.pagesCleaned, 1);
  assert.equal(longText.state.destroyed, 1);
});

test('cleanup failure prevents reporting a successful import', async () => {
  const fixture = documentFixture({ cleanupFails: true });
  await assert.rejects(extractSanitizedPdfText(fixture.task), reason('FAILED'));
});

test('non-PDF and oversized bytes are rejected before parsing', () => {
  assert.throws(() => validatePdfImportBytes(Buffer.from('not a PDF')), reason('INVALID_PDF'));
  assert.throws(() => validatePdfImportBytes(new Uint8Array(maxPdfImportBytes + 1)), reason('TOO_LARGE'));
  assert.doesNotThrow(() => validatePdfImportBytes(Buffer.from('%PDF-1.7\nfictional fixture')));
});

test('bounded file reads use fictional temporary fixtures and honor pre-cancellation', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'job-companion-pdf-import-'));
  try {
    const filename = path.join(directory, 'fictional.pdf');
    const bytes = Buffer.from('%PDF-1.7\nfictional selectable-text fixture');
    writeFileSync(filename, bytes);
    const controller = new AbortController();
    assert.deepEqual(await readPdfImportFile(filename, controller.signal), Uint8Array.from(bytes));
    await assert.rejects(readPdfImportFile('https://example.invalid/resume.pdf', controller.signal), reason('INVALID_PDF'));
    controller.abort();
    await assert.rejects(readPdfImportFile(filename, controller.signal));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('late import results cannot target a different master or later edit', () => {
  const target = { id: 'fictional-master', operationId: 'original-edit' };
  assert.equal(matchesPdfImportTarget(target, target), true);
  assert.equal(matchesPdfImportTarget(null, target), false);
  assert.equal(matchesPdfImportTarget({ ...target, id: 'another-master' }, target), false);
  assert.equal(matchesPdfImportTarget({ ...target, operationId: 'later-edit' }, target), false);
});

test('imported reviewed text is dirty draft state, leaving other fields and attachment intent unchanged', () => {
  const fields = { ...emptyMasterFields(), title: 'Fictional master', latex: 'Raw source', notes: 'Keep notes' };
  const editor: MasterEditorState = {
    id: 'fictional-master', operationId: 'original-edit', revision: null,
    fields, baseline: fields, originalFile: null, staged: null, fileChange: { action: 'keep' },
  };
  const imported = { ...editor, fields: { ...fields, text: 'Reviewed imported draft' } };
  assert.equal(masterEditorIsDirty(editor, false), false);
  assert.equal(masterEditorIsDirty(imported, false), true);
  assert.equal(imported.fields.latex, fields.latex);
  assert.equal(imported.fields.notes, fields.notes);
  assert.deepEqual(imported.fileChange, editor.fileChange);
});
