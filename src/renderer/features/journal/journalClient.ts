import type { JournalApi } from '../../../shared/contracts/journal';

export const journalClient: JournalApi = {
  setWindowState: request => window.journal.setWindowState(request),
  resolveWindowAction: request => window.journal.resolveWindowAction(request),
  requestReload: () => window.journal.requestReload(),
  onWindowAction: listener => window.journal.onWindowAction(listener),
    operation: request => window.journal.operation(request),
    sources: request => window.journal.sources(request),
  get: request => window.journal.get(request),
  list: request => window.journal.list(request),
  saveDay: request => window.journal.saveDay(request),
  saveWeek: request => window.journal.saveWeek(request),
  saveReview: request => window.journal.saveReview(request),
  deleteDay: request => window.journal.deleteDay(request),
  positions: () => window.journal.positions(),
  previewPosition: request => window.journal.previewPosition(request),
  confirmPosition: request => window.journal.confirmPosition(request),
  previewPdf: request => window.journal.previewPdf(request),
  exportPdf: request => window.journal.exportPdf(request),
};
