import type { DatabaseSync } from 'node:sqlite';

/** Recreates the retired legacy slot for fixtures that simulate pre-version-eleven profiles. */
export function createLegacyBaseCvTable(database: DatabaseSync): void {
  database.exec(
    "CREATE TABLE base_cv (id TEXT PRIMARY KEY NOT NULL CHECK(id='default'), data TEXT NOT NULL, updated_at TEXT NOT NULL)",
  );
}
