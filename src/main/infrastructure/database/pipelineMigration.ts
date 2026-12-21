import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';

const storedApplication = z.object({ status: z.string() }).passthrough();
const statusMapping: Record<string, string> = {
  Saved: 'Backlog', Wishlist: 'Backlog', Applied: 'Resume', Interviewing: 'Interview',
  Withdrawn: 'Discard', Backlog: 'Backlog', Resume: 'Resume', Interview: 'Interview',
  Offer: 'Offer', Rejected: 'Rejected', Discard: 'Discard',
};

/** Called inside the version-four transaction; never rewrite dates or audit history. */
export function migratePipelineStatuses(database: DatabaseSync): void {
  const rows = database.prepare('SELECT id,data FROM applications').all();
  const update = database.prepare('UPDATE applications SET data=? WHERE id=?');
  for (const row of rows) {
    if (typeof row.id !== 'string' || typeof row.data !== 'string') {
      throw new Error('Invalid stored application');
    }
    const input = storedApplication.parse(JSON.parse(row.data));
    const status = Object.prototype.hasOwnProperty.call(statusMapping, input.status)
      ? statusMapping[input.status] : undefined;
    if (!status) throw new Error('Unsupported stored pipeline status');
    if (status !== input.status) update.run(JSON.stringify({ ...input, status }), row.id);
  }
}
