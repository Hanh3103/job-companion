import type { JournalApi } from '../../../shared/contracts/journal';

export const journalClient: JournalApi = {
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
