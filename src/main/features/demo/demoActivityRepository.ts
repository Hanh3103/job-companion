import type { DatabaseSync } from 'node:sqlite';
import { SqliteActivityRepository } from '../activity/sqliteActivityRepository';

/** Demo-only savepoints keep normal validated services inside one atomic seed/reset. */
export class DemoActivityRepository extends SqliteActivityRepository {
  private nextSavepoint = 0;

  constructor(private readonly connection: DatabaseSync) {
    super(connection);
  }

  override transaction<T>(operation: () => T): T {
    const name = 'demo_' + String(++this.nextSavepoint);
    this.connection.exec('SAVEPOINT ' + name);
    try {
      const result = operation();
      this.connection.exec('RELEASE SAVEPOINT ' + name);
      return result;
    } catch (error) {
      try {
        this.connection.exec('ROLLBACK TO SAVEPOINT ' + name);
        this.connection.exec('RELEASE SAVEPOINT ' + name);
      } catch {
        // Preserve the original error; an enclosing reset also rolls back.
      }
      throw error;
    }
  }
}
