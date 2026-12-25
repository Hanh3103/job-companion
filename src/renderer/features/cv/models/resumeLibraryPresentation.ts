export function fileDescription(file: { size: number; updatedAt: string }): string {
  const date = new Date(file.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return Math.ceil(file.size / 1024) + ' KiB · ' + date;
}
