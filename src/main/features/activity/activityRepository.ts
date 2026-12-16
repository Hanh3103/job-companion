import type {
  ActivityEvent, ApplicationEntry, Interview,
} from '../../../shared/contracts/activity';

export interface ApplicationChangeLog {
  transaction<T>(operation: () => T): T;
  append(event: ActivityEvent): void;
}

export interface ActivityRepository extends ApplicationChangeLog {
  events(applicationId: string): ActivityEvent[];
  interviews(applicationId?: string): Interview[];
  entries(applicationId?: string): ApplicationEntry[];
  findInterview(applicationId: string, id: string): Interview | null;
  findEntry(applicationId: string, id: string): ApplicationEntry | null;
  createInterview(interview: Interview): void;
  updateInterview(interview: Interview): boolean;
  createEntry(entry: ApplicationEntry): void;
  updateEntry(entry: ApplicationEntry): boolean;
  removeEntry(applicationId: string, id: string): boolean;
}
