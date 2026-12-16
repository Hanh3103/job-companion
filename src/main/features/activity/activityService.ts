import { randomUUID } from 'node:crypto';
import { applicationId } from '../../../shared/contracts/application';
import {
  entryInput, interviewInput, interviewFields, hasInterviewScheduleChanged, getEntryInput, getInterviewInput,
  type ActivityBundle, type ActivityEvent, type ApplicationEntry, type DashboardData,
  type EntryInput, type Interview, type InterviewInput,
} from '../../../shared/contracts/activity';
import { resolveInterviewTime } from '../../../shared/time/interviewTime';
import type { ApplicationRepository } from '../applications/applicationRepository';
import { OperationError } from '../../infrastructure/ipc/operationError';
import type { ActivityRepository } from './activityRepository';

interface ActivityServiceOptions {
  createId?: () => string;
  now?: () => string;
}

export class ActivityService {
  private readonly createId: () => string;
  private readonly now: () => string;

  constructor(
    private readonly applications: ApplicationRepository,
    private readonly repository: ActivityRepository,
    options: ActivityServiceOptions = {},
  ) {
    this.createId = options.createId ?? randomUUID;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  private requireApplication(id: string): void {
    if (!this.applications.findById(applicationId.parse(id))) {
      throw new OperationError('NOT_FOUND', 'This application no longer exists.');
    }
  }

  private record(applicationId: string, kind: ActivityEvent['kind'], summary: string, occurredAt: string): void {
    this.repository.append({ id: this.createId(), applicationId, kind, summary, occurredAt });
  }

  dashboard(): DashboardData {
    return this.repository.transaction(() => ({
      applications: this.applications.list(),
      interviews: this.repository.interviews(),
      entries: this.repository.entries(),
    }));
  }

  forApplication(id: string): ActivityBundle {
    return this.repository.transaction(() => {
      this.requireApplication(id);
      return {
        events: this.repository.events(id),
        interviews: this.repository.interviews(id),
        entries: this.repository.entries(id),
      };
    });
  }

  createInterview(applicationId: string, input: InterviewInput): Interview {
    const validated = interviewInput.parse(input);
    const instant = resolveInterviewTime(validated);
    if (!instant.ok) throw new OperationError('VALIDATION', instant.message);
    return this.repository.transaction(() => {
      this.requireApplication(applicationId);
      const timestamp = this.now();
      const record: Interview = {
        ...validated, id: this.createId(), applicationId, startsAt: instant.startsAt,
        createdAt: timestamp, updatedAt: timestamp,
      };
      this.repository.createInterview(record);
      this.record(applicationId, 'interview_created', 'Interview ' + record.id + ' (' + record.title + ') created (' + record.status + ').', timestamp);
      return record;
    });
  }

  updateInterview(applicationId: string, id: string, input: InterviewInput): Interview {
    const validatedId = applicationIdSchema(id);
    const validated = interviewFields.parse(input);
    return this.repository.transaction(() => {
      this.requireApplication(applicationId);
      const existing = this.repository.findInterview(applicationId, validatedId);
      if (!existing) throw new OperationError('NOT_FOUND', 'This interview no longer exists.');
      const previous = getInterviewInput(existing);
      let startsAt = existing.startsAt;
      if (hasInterviewScheduleChanged(previous, validated)) {
        const instant = resolveInterviewTime(validated);
        if (!instant.ok) throw new OperationError('VALIDATION', instant.message);
        startsAt = instant.startsAt;
      }
      const changed = (Object.keys(validated) as (keyof InterviewInput)[])
        .filter((field) => JSON.stringify(previous[field]) !== JSON.stringify(validated[field]));
      if (changed.length === 0) return existing;
      const timestamp = this.now();
      const record: Interview = {
        ...validated, id, applicationId, startsAt,
        createdAt: existing.createdAt, updatedAt: timestamp,
      };
      if (!this.repository.updateInterview(record)) throw new OperationError('NOT_FOUND', 'This interview no longer exists.');
      let summary = 'Interview ' + record.id + ' (' + record.title + ') edited: '
          + changed.join(', ') + '. State: ' + existing.status + ' to ' + record.status + '.';
      if (existing.startsAt !== record.startsAt || existing.timeZone !== record.timeZone) {
        summary += ' Rescheduled from ' + existing.localDate + ' ' + existing.localTime
          + ' ' + existing.timeZone + ' (UTC' + existing.utcOffset + ') to '
          + record.localDate + ' ' + record.localTime + ' ' + record.timeZone
          + ' (UTC' + record.utcOffset + ').';
      }
      this.record(applicationId, 'interview_updated', summary, timestamp);
      return record;
    });
  }

  createEntry(applicationId: string, input: EntryInput): ApplicationEntry {
    const validated = entryInput.parse(input);
    return this.repository.transaction(() => {
      this.requireApplication(applicationId);
      const timestamp = this.now();
      const record: ApplicationEntry = {
        ...validated, id: this.createId(), applicationId, createdAt: timestamp, updatedAt: timestamp,
      };
      this.repository.createEntry(record);
      this.record(applicationId, 'entry_created', entryLabel(record.kind) + ' created.', timestamp);
      return record;
    });
  }

  updateEntry(applicationId: string, id: string, input: EntryInput): ApplicationEntry {
    const validatedId = applicationIdSchema(id);
    const validated = entryInput.parse(input);
    return this.repository.transaction(() => {
      this.requireApplication(applicationId);
      const existing = this.repository.findEntry(applicationId, validatedId);
      if (!existing) throw new OperationError('NOT_FOUND', 'This note or follow-up no longer exists.');
      if (existing.kind !== validated.kind) throw new OperationError('VALIDATION', 'Entry type cannot be changed after creation.');
      if (JSON.stringify(getEntryInput(existing)) === JSON.stringify(validated)) return existing;
      const timestamp = this.now();
      const record: ApplicationEntry = {
        ...validated, id, applicationId, createdAt: existing.createdAt, updatedAt: timestamp,
      };
      if (!this.repository.updateEntry(record)) throw new OperationError('NOT_FOUND', 'This entry no longer exists.');
      this.record(applicationId, 'entry_updated', entryLabel(record.kind) + ' edited (' + record.state + ').', timestamp);
      return record;
    });
  }

  removeEntry(applicationId: string, id: string): null {
    const validatedId = applicationIdSchema(id);
    return this.repository.transaction(() => {
      this.requireApplication(applicationId);
      const existing = this.repository.findEntry(applicationId, validatedId);
      if (!existing || !this.repository.removeEntry(applicationId, validatedId)) {
        throw new OperationError('NOT_FOUND', 'This note or follow-up no longer exists.');
      }
      this.record(applicationId, 'entry_deleted', entryLabel(existing.kind) + ' deleted.', this.now());
      return null;
    });
  }
}

function applicationIdSchema(id: string): string {
  return applicationId.parse(id);
}

function entryLabel(kind: EntryInput['kind']): string {
  if (kind === 'nextStep') return 'Next step';
  if (kind === 'followUp') return 'Follow-up';
  return 'Personal note';
}
