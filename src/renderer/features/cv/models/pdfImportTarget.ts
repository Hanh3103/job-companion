export interface PdfImportTarget {
  id: string;
  operationId: string;
}

export function matchesPdfImportTarget(current: PdfImportTarget | null, target: PdfImportTarget): boolean {
  return Boolean(current && current.id === target.id && current.operationId === target.operationId);
}
