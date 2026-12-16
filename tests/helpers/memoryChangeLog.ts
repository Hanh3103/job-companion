import type { ActivityEvent } from '../../src/shared/contracts/activity';
import type { ApplicationChangeLog } from '../../src/main/features/activity/activityRepository';

/** Unit-test double only. SQLite integration tests cover rollback semantics. */
export function memoryChangeLog(): ApplicationChangeLog & { events: ActivityEvent[] } {
  const events: ActivityEvent[] = [];
  return {
    events,
    transaction: (operation) => operation(),
    append: (event) => { events.push(event); },
  };
}
