import type {
  DuplicateCleanupRequest,
  DuplicateEvidence,
  DuplicateGroup,
  DuplicateMasterSummary,
  DuplicateScanResult,
} from '../../../../shared/contracts/resumeDuplicates';

export interface DuplicateGroupReview {
  key: string;
  evidence: DuplicateEvidence[];
  masters: DuplicateMasterSummary[];
  confirmed: boolean;
  retainedId: string | null;
}

export function duplicateGroupKey(group: DuplicateGroup): string {
  return group.masters.map(master => master.id).sort().join(':');
}

export function createDuplicateGroupReviews(result: DuplicateScanResult): DuplicateGroupReview[] {
  return result.groups.map(group => ({
    key: duplicateGroupKey(group),
    evidence: [...group.evidence],
    masters: group.masters,
    confirmed: false,
    retainedId: null,
  }));
}

export function duplicateEvidenceLabels(evidence: readonly DuplicateEvidence[]): string[] {
  const labels: string[] = [];
  if (evidence.includes('pdf')) labels.push('Identical PDF content');
  if (evidence.includes('text')) labels.push('Identical reviewed text');
  return labels;
}

export function retainedDuplicateMaster(group: DuplicateGroupReview): DuplicateMasterSummary | null {
  return group.masters.find(master => master.id === group.retainedId) ?? null;
}

export function duplicatesToDelete(group: DuplicateGroupReview): DuplicateMasterSummary[] {
  const retained = retainedDuplicateMaster(group);
  if (!retained) return [];
  return group.masters.filter(master => master.id !== retained.id);
}

export function duplicateGroupBlockMessage(group: DuplicateGroupReview): string {
  const retained = retainedDuplicateMaster(group);
  if (!retained) return '';
  const usedDuplicates = group.masters.filter(master => master.id !== retained.id && master.usageCount > 0);
  if (!usedDuplicates.length) return '';
  if (group.masters.every(master => master.usageCount > 0)) {
    return 'Every master in this group is used by at least one application. No duplicate can be deleted until application links are removed for all but the one you keep.';
  }
  const titles = usedDuplicates
    .map(master => `${master.title} (${master.usageCount} ${master.usageCount === 1 ? 'app' : 'apps'})`)
    .join(', ');
  return `Non-retained masters used by applications cannot be deleted: ${titles}. Choose an in-use master as the retained master, or remove its application links first.`;
}

export function duplicateSelectionIsReady(reviews: readonly DuplicateGroupReview[]): boolean {
  const confirmed = reviews.filter(group => group.confirmed);
  if (!confirmed.length) return false;
  return confirmed.every(group => Boolean(retainedDuplicateMaster(group)) && !duplicateGroupBlockMessage(group));
}

export function duplicateDeletionCount(reviews: readonly DuplicateGroupReview[]): number {
  return reviews
    .filter(group => group.confirmed)
    .reduce((total, group) => total + duplicatesToDelete(group).length, 0);
}

export function buildDuplicateCleanupRequest(reviews: readonly DuplicateGroupReview[]): DuplicateCleanupRequest | null {
  const confirmed = reviews.filter(group => group.confirmed);
  if (!confirmed.length) return null;
  const groups: DuplicateCleanupRequest['groups'] = [];
  for (const group of confirmed) {
    const retained = retainedDuplicateMaster(group);
    if (!retained || duplicateGroupBlockMessage(group)) return null;
    groups.push({
      members: group.masters.map(master => ({ id: master.id, revision: master.revision })),
      retainedId: retained.id,
    });
  }
  return { groups };
}

function formatFieldList(fields: string[]): string {
  if (fields.length === 1) return fields[0] ?? '';
  if (fields.length === 2) return `${fields[0]} and ${fields[1]}`;
  return `${fields.slice(0, -1).join(', ')}, and ${fields[fields.length - 1]}`;
}

export function duplicateDeletionWarnings(group: DuplicateGroupReview): string[] {
  if (!group.confirmed) return [];
  const retained = retainedDuplicateMaster(group);
  if (!retained) return [];
  const warnings: string[] = [];
  if (retained.archived) {
    warnings.push(`Retained master “${retained.title}” is archived and will stay archived. No application links are moved to it.`);
  }
  for (const duplicate of group.masters) {
    if (duplicate.id === retained.id) continue;
    const missingFields: string[] = [];
    if (duplicate.hasText && duplicate.textClass !== retained.textClass) missingFields.push('reviewed text');
    if (duplicate.hasNotes && duplicate.notesClass !== retained.notesClass) missingFields.push('notes');
    if (duplicate.hasLatex && duplicate.latexClass !== retained.latexClass) missingFields.push('LaTeX source');
    if (!missingFields.length) continue;
    warnings.push(`Deleting “${duplicate.title}” removes ${formatFieldList(missingFields)} that the retained master does not have.`);
  }
  return warnings;
}
