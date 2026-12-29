import { BrowserWindow, dialog } from 'electron';
import { randomUUID } from 'node:crypto';
import { lstat, open, unlink, link, rename } from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
import {
  reflectionFields, talkingFields, type ExportPreview, type JournalReview,
  type exportPreviewSchema,
} from '../../../shared/contracts/journal';
import { inJournalRange } from '../../../shared/contracts/journalCalendar';
import { JournalError, JournalRepository } from './journalRepository';

function escapeText(text: string): string {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return text.replace(/[&<>"']/g, character => entities[character] ?? character);
}

function paragraph(label: string, value: string): string {
  if (!value.trim()) return '';
  return '<section><h3>' + escapeText(label) + '</h3><p>' + escapeText(value) + '</p></section>';
}

function printDocument(preview: ExportPreview): string {
  const input = preview.review.input;
  if (!input) throw new JournalError('NOT_FOUND', 'The selected summary is no longer available.');
  const roles = [input.currentRole, input.targetRole].filter(role => role.trim()).map(escapeText).join(' → ');
  const achievements = preview.included.map((item, index) => '<article><h3>Achievement ' + (index + 1) + '</h3><p>'
    + escapeText(item.date + ' · ' + (item.position?.title ?? 'Unassigned') + ' · Manual entry') + '</p>'
    + paragraph('Achievement', item.achievement) + paragraph('Impact and proof', item.impact)
    + paragraph('Next-level skill', item.skill) + '</article>').join('');
  const reflections = reflectionFields.map(([key, label]) => paragraph(label, input.reflections[key])).join('');
  const talking = talkingFields.map(([key, label]) => paragraph(label, input.talking[key])).join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src &#39;none&#39;; style-src &#39;unsafe-inline&#39;">'
    + '<title>Work Journal review</title><style>@page{size:A4;margin:18mm}body{font:11pt "Segoe UI",sans-serif;color:#1c1b18;line-height:1.5}h1,h2,h3{break-after:avoid}h1{font-size:21pt}h2{font-size:15pt;margin-top:22pt}h3{font-size:12pt;margin-bottom:4pt}p{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:4pt;orphans:3;widows:3}article{border-top:1px solid #cec8ba;padding-top:8pt}section{break-inside:auto}article h3{color:#8b2626}</style></head><body>'
    + '<h1>Job Companion · Work Journal</h1><h2>Year-end summary</h2><p>' + escapeText(input.from + ' – ' + input.to)
    + '</p><p>' + roles + '</p><p>Show: ' + escapeText(preview.filterLabel) + ' · ' + preview.included.length
    + ' included · ' + preview.excluded + ' excluded</p><h2>Top achievements</h2>' + achievements
    + '<h2>Promotion readiness &amp; reflections — review-wide</h2>' + reflections
    + '<h2>Meeting talking points — review-wide</h2>' + talking + '</body></html>';
}

export class JournalPdf {
  private readonly previews = new Map<string, { preview: ExportPreview; expires: number }>();
  constructor(private readonly repository: JournalRepository) {}

  preview(request: z.infer<typeof exportPreviewSchema>): ExportPreview {
    const review = this.repository.get('review', request.key) as JournalReview | null;
    if (!review?.input) throw new JournalError('NOT_FOUND', 'Save and select a summary before exporting.');
    if (review.revision !== request.expectedRevision) throw new JournalError('CONFLICT', 'The saved summary changed. Reload it before previewing.');
    const positions = this.repository.positions().positions;
    const selected = positions.find(position => position.id === request.filter);
    const captured = review.input.achievements.find(item => item.position?.id === request.filter)?.position;
    if (request.filter !== 'all' && request.filter !== 'unassigned' && !selected && !captured) throw new JournalError('VALIDATION', 'Choose an available position filter.');
    const included = review.input.achievements.filter(item => inJournalRange(item.date, review.input!.from, review.input!.to)
      && (request.filter === 'all' || (request.filter === 'unassigned' ? item.position === null : item.position?.id === request.filter)));
    const preview: ExportPreview = {
      token: randomUUID(), review, filter: request.filter,
      filterLabel: request.filter === 'all' ? 'All positions' : request.filter === 'unassigned' ? 'Unassigned' : selected?.title ?? captured?.title ?? '',
      included, excluded: review.input.achievements.length - included.length,
    };
    const now = Date.now();
    for (const [token, pending] of this.previews) if (pending.expires < now) this.previews.delete(token);
    if (this.previews.size >= 20) this.previews.delete(this.previews.keys().next().value ?? '');
    this.previews.set(preview.token, { preview, expires: now + 10 * 60 * 1000 });
    return preview;
  }

  private assertCurrent(preview: ExportPreview): void {
    if (this.repository.get('review', preview.review.key)?.revision !== preview.review.revision) {
      throw new JournalError('CONFLICT', 'The saved summary changed. Review a fresh export preview.');
    }
  }

  async export(token: string): Promise<{ canceled: boolean; cleanupWarning?: string }> {
    const pending = this.previews.get(token);
    this.previews.delete(token);
    if (!pending || pending.expires < Date.now()) throw new JournalError('CONFLICT', 'The export preview expired. Review a fresh preview.');
    const { preview } = pending;
    this.assertCurrent(preview);
    const choice = await dialog.showSaveDialog({ title: 'Export Work Journal PDF', defaultPath: 'work-journal-review.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }], properties: ['showOverwriteConfirmation'] });
    if (choice.canceled || !choice.filePath) return { canceled: true };
    const filename = choice.filePath;
    if (path.extname(filename).toLowerCase() !== '.pdf') throw new JournalError('VALIDATION', 'Choose a filename ending in .pdf.');
    let original;
    try { original = await lstat(filename); } catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') throw error;
    }
    if (original && (!original.isFile() || original.isSymbolicLink())) throw new JournalError('VALIDATION', 'Select a regular PDF file or a new filename.');
    if (original) {
      const confirmation = await dialog.showMessageBox({
        type: 'warning', title: 'Replace PDF?',
        message: 'Replace ' + path.basename(filename) + '?',
        detail: 'The selected existing PDF will be checked again immediately before replacement. Do not edit or replace the destination during export.',
        buttons: ['Cancel', 'Replace PDF'], defaultId: 0, cancelId: 0,
      });
      if (confirmation.response !== 1) return { canceled: true };
    }
    this.assertCurrent(preview);
    const surface = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false, partition: 'journal-print-' + randomUUID() } });
    surface.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    surface.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    surface.webContents.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'file://*/*', 'ws://*/*', 'wss://*/*'] }, (_details, callback) => callback({ cancel: true }));
    const temporary = path.join(path.dirname(filename), '.journal-' + randomUUID() + '.tmp');
    let temporaryExists = false;
    let installed = false;
    let primaryFailure: unknown;
    const outcome: { canceled: boolean; cleanupWarning?: string } = { canceled: false };
    try {
      await surface.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(printDocument(preview)));
      const bytes = await surface.webContents.printToPDF({ printBackground: false, pageSize: 'A4', preferCSSPageSize: true });
      if (bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('Invalid print result.');
      this.assertCurrent(preview);
      const file = await open(temporary, 'wx', 0o600);
      temporaryExists = true;
      try { await file.writeFile(bytes); await file.sync(); } finally { await file.close(); }
      this.assertCurrent(preview);
      if (original) {
        const current = await lstat(filename);
        if (!current.isFile() || current.isSymbolicLink() || current.dev !== original.dev || current.ino !== original.ino
          || current.size !== original.size || current.mtimeMs !== original.mtimeMs || current.ctimeMs !== original.ctimeMs) {
          throw new JournalError('CONFLICT', 'The destination changed after confirmation. Review a fresh export and confirm the destination again.');
        }
        // Same-directory rename atomically replaces the confirmed regular file where supported.
        // Failure leaves the existing destination intact; never unlink it as a fallback.
        await rename(temporary, filename);
        temporaryExists = false;
      } else {
        await link(temporary, filename);
      }
      installed = true;
      return outcome;
    } catch (failure) {
      primaryFailure = failure;
      throw failure;
    } finally {
      surface.destroy();
      if (temporaryExists) {
        try { await unlink(temporary); } catch (failure) {
          if (installed) outcome.cleanupWarning = 'PDF exported, but its temporary sibling file could not be removed from the destination folder.';
          else if (primaryFailure instanceof JournalError) throw new JournalError(primaryFailure.code, primaryFailure.message + ' The temporary export file also could not be removed.');
          else throw new JournalError('EXPORT_FAILED', 'PDF export failed, and its temporary sibling file could not be removed. Your journal records are unchanged.');
        }
      }
    }
  }
}
