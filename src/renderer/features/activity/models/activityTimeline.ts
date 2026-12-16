import type { ActivityBundle, ActivityEvent, ApplicationEntry } from '../../../../shared/contracts/activity';

export type TimelineItem =
  | { source: 'system'; id: string; occurredAt: string; event: ActivityEvent }
  | { source: 'personal'; id: string; occurredAt: string; entry: ApplicationEntry };

export function buildActivityTimeline(bundle: ActivityBundle): TimelineItem[] {
  const events: TimelineItem[] = bundle.events.map((event) => ({
    source: 'system', id: event.id, occurredAt: event.occurredAt, event,
  }));
  const entries: TimelineItem[] = bundle.entries.map((entry) => ({
    source: 'personal', id: entry.id, occurredAt: entry.createdAt, entry,
  }));
  return [...events, ...entries].sort((first, second) => {
    return second.occurredAt.localeCompare(first.occurredAt)
      || second.id.localeCompare(first.id) || first.source.localeCompare(second.source);
  });
}
