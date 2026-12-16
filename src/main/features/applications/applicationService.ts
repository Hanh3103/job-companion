import { randomUUID } from 'node:crypto';
import {
  applicationId, applicationInput, getApplicationInput, statusFilter,
  type Application, type ApplicationInput, type StatusFilter,
} from '../../../shared/contracts/application';
import type { ActivityEvent } from '../../../shared/contracts/activity';
import type { ApplicationChangeLog } from '../activity/activityRepository';
import { OperationError } from '../../infrastructure/ipc/operationError';
import type { ApplicationRepository } from './applicationRepository';

export class ApplicationNotFoundError extends OperationError {
  constructor() {
    super('NOT_FOUND', 'This application no longer exists. Your edits are retained.');
    this.name = 'ApplicationNotFoundError';
  }
}

export interface ApplicationServiceOptions {
  createId?: () => string;
  now?: () => string;
}

export class ApplicationService {
  private readonly createId: () => string;
  private readonly now: () => string;

  constructor(
    private readonly repository: ApplicationRepository,
    private readonly history: ApplicationChangeLog,
    options: ApplicationServiceOptions = {},
  ) {
    this.createId = options.createId ?? randomUUID;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  private record(applicationId: string, kind: ActivityEvent['kind'], summary: string, occurredAt: string): void {
    this.history.append({ id: this.createId(), applicationId, kind, summary, occurredAt });
  }

  list(filter: StatusFilter): Application[] {
    const validatedFilter = statusFilter.parse(filter);
    return this.repository.list()
      .filter((application) => validatedFilter === 'All' || application.status === validatedFilter)
      .sort((first, second) => (first.deadline || '9999-99-99').localeCompare(second.deadline || '9999-99-99')
        || first.id.localeCompare(second.id));
  }

  create(input: ApplicationInput): Application {
    const validatedInput = applicationInput.parse(input);
    return this.history.transaction(() => {
      const timestamp = this.now();
      const application: Application = {
        ...validatedInput, id: this.createId(), createdAt: timestamp, updatedAt: timestamp,
      };
      this.repository.create(application);
      this.record(application.id, 'application_created', 'Application created.', timestamp);
      return application;
    });
  }

  update(id: string, input: ApplicationInput): Application {
    const validatedId = applicationId.parse(id);
    const validatedInput = applicationInput.parse(input);
    return this.history.transaction(() => {
      const existing = this.repository.findById(validatedId);
      if (!existing) throw new ApplicationNotFoundError();
      const oldInput = getApplicationInput(existing);
      const changedFields = (Object.keys(validatedInput) as (keyof ApplicationInput)[])
        .filter((field) => JSON.stringify(oldInput[field]) !== JSON.stringify(validatedInput[field]));
      if (changedFields.length === 0) return existing;
      const timestamp = this.now();
      const updated: Application = {
        ...validatedInput, id: existing.id, createdAt: existing.createdAt, updatedAt: timestamp,
      };
      if (!this.repository.update(updated)) throw new ApplicationNotFoundError();
      if (changedFields.includes('status')) {
        this.record(id, 'status_changed', 'Status changed from ' + existing.status + ' to ' + updated.status + '.', timestamp);
      }
      const editedFields = changedFields.filter((field) => field !== 'status');
      if (editedFields.length > 0) {
        this.record(id, 'application_updated', 'Application fields edited: ' + editedFields.join(', ') + '.', timestamp);
      }
      return updated;
    });
  }

  remove(id: string): null {
    const validatedId = applicationId.parse(id);
    return this.history.transaction(() => {
      // Foreign-key cascades remove this application's history, entries, and interviews together.
      if (!this.repository.remove(validatedId)) throw new ApplicationNotFoundError();
      return null;
    });
  }
}
