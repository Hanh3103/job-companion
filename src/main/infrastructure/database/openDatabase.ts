import { DatabaseSync } from 'node:sqlite';

/** Open the existing schema without changing the database location or record format. */
export function openDatabase(filename: string): DatabaseSync {
  const database = new DatabaseSync(filename);

  try {
    database.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
    const version = database.prepare('PRAGMA user_version').get();

    if (!version || typeof version.user_version !== 'number' || version.user_version > 1) {
      throw new Error('Unsupported database version');
    }

    if (version.user_version === 0) {
      database.exec('BEGIN IMMEDIATE');

      try {
        database.exec(
          'CREATE TABLE applications(id TEXT PRIMARY KEY,data TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);' +
          ' PRAGMA user_version=1; COMMIT;',
        );
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    }

    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}
