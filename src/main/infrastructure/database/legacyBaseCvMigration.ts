import type { DatabaseSync } from 'node:sqlite';

/**
 * Version eleven drops the profile-wide legacy resume slot.
 * The Resume library masters replaced it; historical v8 import rules still run before this step.
 */
export function dropLegacyBaseCv(database: DatabaseSync): void {
  const table = database.prepare(
    "SELECT name FROM sqlite_schema WHERE type='table' AND name='base_cv'",
  ).get();
  if (!table) {
    throw new Error('Legacy base_cv table is missing. Existing data was not reset.');
  }
  database.exec('DROP TABLE base_cv');
}
