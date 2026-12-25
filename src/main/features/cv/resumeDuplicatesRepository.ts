import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  duplicateCleanupRequest,
  type DuplicateCleanupRequest,
  type DuplicateCleanupResult,
  type DuplicateEvidence,
  type DuplicateGroup,
  type DuplicateMasterSummary,
  type DuplicateScanResult,
} from '../../../shared/contracts/resumeDuplicates';
import { OperationError } from '../../infrastructure/ipc/operationError';

/** Short normalized text is too ambiguous to treat as proof of duplicate resume content. */
export const minimumDuplicateTextLength = 40;

export function normalizeDuplicateText(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .trim()
    .replace(/\s+/g, ' ');
}

const masterScanRow = z.object({
  id: z.string().uuid(),
  revision: z.number().int().positive(),
  title: z.string(),
  latex: z.string(),
  text: z.string(),
  notes: z.string(),
  archived: z.number().int(),
  updated_at: z.string(),
  file_name: z.string().nullable(),
  file_size: z.number().int().nullable(),
  file_updated: z.string().nullable(),
  used_count: z.number().int().nonnegative(),
});
type MasterScanRow = z.infer<typeof masterScanRow>;

const scanQuery = `SELECT m.id,m.revision,m.title,m.latex,m.text,m.notes,m.archived,m.updated_at,
  f.name AS file_name,f.size AS file_size,f.updated_at AS file_updated,
  (SELECT COUNT(*) FROM application_master_resumes a WHERE a.master_id=m.id) AS used_count
  FROM master_resumes m LEFT JOIN master_resume_files f ON f.master_id=m.id
  ORDER BY m.id`;

function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function hasEligibleDuplicateText(normalized: string): boolean {
  return Array.from(normalized).length >= minimumDuplicateTextLength;
}

function addBucket(map: Map<string, string[]>, key: string, id: string): void {
  const existing = map.get(key);
  if (existing) existing.push(id);
  else map.set(key, [id]);
}

function nextContentClass(classes: Map<string, number>, value: string): number {
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const existing = classes.get(trimmed);
  if (existing !== undefined) return existing;
  const next = classes.size + 1;
  classes.set(trimmed, next);
  return next;
}

function unionBuckets(
  buckets: Map<string, string[]>,
  union: (left: string, right: string) => void,
): Set<string> {
  const duplicateMembers = new Set<string>();
  for (const members of buckets.values()) {
    if (members.length < 2) continue;
    const first = members[0];
    if (!first) continue;
    duplicateMembers.add(first);
    for (const member of members.slice(1)) {
      duplicateMembers.add(member);
      union(first, member);
    }
  }
  return duplicateMembers;
}

function compareRows(left: MasterScanRow, right: MasterScanRow): number {
  return Number(left.archived === 1) - Number(right.archived === 1)
    || right.updated_at.localeCompare(left.updated_at)
    || left.title.localeCompare(right.title)
    || left.id.localeCompare(right.id);
}

function summarizeRow(
  row: MasterScanRow,
  textClasses: Map<string, number>,
  notesClasses: Map<string, number>,
  latexClasses: Map<string, number>,
): DuplicateMasterSummary {
  return {
    id: row.id,
    revision: row.revision,
    title: row.title,
    archived: row.archived === 1,
    updatedAt: row.updated_at,
    hasText: Boolean(row.text.trim()),
    hasLatex: Boolean(row.latex.trim()),
    hasNotes: Boolean(row.notes.trim()),
    textClass: nextContentClass(textClasses, row.text),
    notesClass: nextContentClass(notesClasses, row.notes),
    latexClass: nextContentClass(latexClasses, row.latex),
    file: row.file_name === null ? null : {
      name: row.file_name,
      size: row.file_size ?? 0,
      updatedAt: row.file_updated ?? row.updated_at,
    },
    usageCount: row.used_count,
  };
}

export function scanDuplicateMasters(database: DatabaseSync): DuplicateScanResult {
  const rows = database.prepare(scanQuery).all().map(row => masterScanRow.parse(row));
  const rowsById = new Map<string, MasterScanRow>();
  const parent = new Map<string, string>();
  const pdfBuckets = new Map<string, string[]>();
  const textBuckets = new Map<string, string[]>();
  const readFileContent = database.prepare('SELECT content FROM master_resume_files WHERE master_id=?');

  for (const row of rows) {
    rowsById.set(row.id, row);
    parent.set(row.id, row.id);

    if (row.file_name && /\.pdf$/i.test(row.file_name)) {
      const fileRow = readFileContent.get(row.id);
      const content = fileRow?.content;
      if (content instanceof Uint8Array && content.byteLength > 0) {
        addBucket(pdfBuckets, sha256(content), row.id);
      }
    }

    const normalizedText = normalizeDuplicateText(row.text);
    if (hasEligibleDuplicateText(normalizedText)) {
      addBucket(textBuckets, sha256(normalizedText), row.id);
    }
  }

  function find(id: string): string {
    const current = parent.get(id);
    if (current === undefined || current === id) return id;
    const root = find(current);
    parent.set(id, root);
    return root;
  }

  function union(left: string, right: string): void {
    const leftRoot = find(left);
    const rightRoot = find(right);
    if (leftRoot !== rightRoot) parent.set(rightRoot, leftRoot);
  }

  const pdfDuplicateMembers = unionBuckets(pdfBuckets, union);
  const textDuplicateMembers = unionBuckets(textBuckets, union);

  const groupsByRoot = new Map<string, MasterScanRow[]>();
  for (const row of rows) {
    const root = find(row.id);
    const existing = groupsByRoot.get(root);
    if (existing) existing.push(row);
    else groupsByRoot.set(root, [row]);
  }

  /* Content classes stay local to one duplicate group so the renderer can warn about
     content loss without receiving source text or a cross-group fingerprint. */
  const groups: DuplicateGroup[] = [];
  for (const members of groupsByRoot.values()) {
    if (members.length < 2) continue;
    const evidence: DuplicateEvidence[] = [];
    if (members.some(member => pdfDuplicateMembers.has(member.id))) evidence.push('pdf');
    if (members.some(member => textDuplicateMembers.has(member.id))) evidence.push('text');
    if (!evidence.length) continue;
    members.sort(compareRows);
    const textClasses = new Map<string, number>();
    const notesClasses = new Map<string, number>();
    const latexClasses = new Map<string, number>();
    groups.push({
      evidence,
      masters: members.map(row => summarizeRow(row, textClasses, notesClasses, latexClasses)),
    });
  }
  groups.sort((left, right) => {
    const leftFirst = left.masters[0];
    const rightFirst = right.masters[0];
    return (leftFirst?.title ?? '').localeCompare(rightFirst?.title ?? '')
      || (leftFirst?.id ?? '').localeCompare(rightFirst?.id ?? '');
  });

  return { groups };
}

function groupSignature(members: ReadonlyArray<{ id: string; revision: number }>): string {
  return members
    .map(member => member.id + ':' + member.revision)
    .sort()
    .join('|');
}

function transaction<T>(database: DatabaseSync, operation: () => T): T {
  database.exec('SAVEPOINT resume_duplicate_cleanup');
  try {
    const result = operation();
    database.exec('RELEASE resume_duplicate_cleanup');
    return result;
  } catch (error) {
    database.exec('ROLLBACK TO resume_duplicate_cleanup; RELEASE resume_duplicate_cleanup');
    throw error;
  }
}

export function deleteUnusedDuplicateMasters(
  database: DatabaseSync,
  request: DuplicateCleanupRequest,
): DuplicateCleanupResult {
  const input = duplicateCleanupRequest.parse(request);

  return transaction(database, () => {
    const currentGroups = new Map<string, DuplicateGroup>();
    for (const group of scanDuplicateMasters(database).groups) {
      currentGroups.set(groupSignature(group.masters), group);
    }

    const selectedGroups: Array<{ group: DuplicateGroup; retainedId: string }> = [];
    const selectedMemberIds = new Set<string>();
    let deletedCount = 0;

    for (const selection of input.groups) {
      const group = currentGroups.get(groupSignature(selection.members));
      if (!group) {
        throw new OperationError(
          'VALIDATION',
          'The duplicate groups changed. Refresh duplicate detection and review the current groups before deleting.',
        );
      }
      for (const member of group.masters) {
        if (selectedMemberIds.has(member.id)) {
          throw new OperationError('VALIDATION', 'A master appears in more than one selected duplicate group.');
        }
        selectedMemberIds.add(member.id);
      }
      selectedGroups.push({ group, retainedId: selection.retainedId });
      deletedCount += group.masters.length - 1;
    }

    const isLinked = database.prepare('SELECT 1 AS linked FROM application_master_resumes WHERE master_id=? LIMIT 1');
    for (const selected of selectedGroups) {
      for (const member of selected.group.masters) {
        if (member.id === selected.retainedId) continue;
        if (!isLinked.get(member.id)) continue;
        throw new OperationError(
          'VALIDATION',
          'A duplicate selected for deletion is now used by an application. Choose an in-use master as retained or remove its application links first.',
        );
      }
    }

    const removeMaster = database.prepare('DELETE FROM master_resumes WHERE id=? AND revision=?');
    for (const selected of selectedGroups) {
      for (const member of selected.group.masters) {
        if (member.id === selected.retainedId) continue;
        const written = removeMaster.run(member.id, member.revision);
        if (Number(written.changes) !== 1) {
          throw new OperationError(
            'VALIDATION',
            'A duplicate changed while cleaning up. Refresh duplicate detection and review the current groups.',
          );
        }
      }
    }

    return { deletedCount, retainedCount: selectedGroups.length };
  });
}
