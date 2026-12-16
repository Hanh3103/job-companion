import { randomUUID } from 'node:crypto';
import {
  applicationId,
  applicationInput,
  statusFilter,
  type Application,
  type ApplicationInput,
  type StatusFilter,
} from '../../../shared/contracts/application';
import type { ApplicationRepository } from './applicationRepository';

export class ApplicationNotFoundError extends Error {
  constructor() {
    super('This application no longer exists. Your edits are retained.');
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
    options: ApplicationServiceOptions = {},
  ) {
    this.createId = options.createId ?? randomUUID;
    this.now = options.now ?? (() => new Date().toISOString());
  }

  list(filter: StatusFilter): Application[] {
    const validatedFilter = statusFilter.parse(filter);
    return this.repository.list()
      .filter((application) => validatedFilter === 'All' || application.status === validatedFilter)
      .sort((first, second) => {
        const dateOrder = (first.deadline || '9999-99-99')
          .localeCompare(second.deadline || '9999-99-99');
        return dateOrder || first.id.localeCompare(second.id);
      });
  }

  create(input: ApplicationInput): Application {
    const validatedInput = applicationInput.parse(input);
    const timestamp = this.now();
    const application: Application = {
      ...validatedInput,
      id: this.createId(),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    this.repository.create(application);
    return application;
  }

  update(id: string, input: ApplicationInput): Application {
    const validatedId = applicationId.parse(id);
    const validatedInput = applicationInput.parse(input);
    const existingApplication = this.repository.findById(validatedId);

    if (!existingApplication) {
      throw new ApplicationNotFoundError();
    }

    const updatedApplication: Application = {
      ...validatedInput,
      id: existingApplication.id,
      createdAt: existingApplication.createdAt,
      updatedAt: this.now(),
    };

    if (!this.repository.update(updatedApplication)) {
      throw new ApplicationNotFoundError();
    }

    return updatedApplication;
  }

  remove(id: string): null {
    if (!this.repository.remove(applicationId.parse(id))) {
      throw new ApplicationNotFoundError();
    }
    return null;
  }
}
