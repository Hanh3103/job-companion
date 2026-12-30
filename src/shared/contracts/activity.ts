import { z } from 'zod';
import { applicationId, applicationInput, interviewStages, type Application, type Result } from './application';
import { currentUtcOffset, defaultInterviewTimeZone, resolveInterviewTime } from '../time/interviewTime';

export const interviewStatuses = ['scheduled', 'completed', 'canceled'] as const;
export const entryKinds = ['note', 'nextStep', 'followUp'] as const;
export const entryStates = ['open', 'done'] as const;
export const activityKinds = [
  'application_created', 'application_updated', 'status_changed',
  'interview_created', 'interview_updated', 'entry_created', 'entry_updated', 'entry_deleted',
] as const;

export const interviewFields = z.object({
  title: z.string().trim().min(1, 'Interview title is required.').max(200),
  localDate: applicationInput.shape.appliedDate.refine((value) => value !== '', 'Date is required.'),
  localTime: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, 'Use a valid 24-hour time.'),
  timeZone: z.string().trim().min(1).max(100),
  utcOffset: z.string().regex(/^[+-](?:(?:0[0-9]|1[0-3]):[0-5][0-9]|14:00)$/, 'Use an offset such as +01:00.'),
  status: z.enum(interviewStatuses),
  round: z.union([z.literal(''), z.enum(interviewStages)]).default(''),
  notes: z.string().max(10000),
  location: z.string().max(2048).optional(),
}).strict();

export const interviewInput = interviewFields.superRefine((input, context) => {
  const result = resolveInterviewTime(input);
  if (!result.ok) context.addIssue({ code: 'custom', path: ['localTime'], message: result.message });
});

export const entryInput = z.object({
  kind: z.enum(entryKinds),
  title: z.string().trim().min(1, 'Title is required.').max(200),
  body: z.string().max(10000),
  dueDate: applicationInput.shape.deadline,
  state: z.enum(entryStates),
}).strict().superRefine((input, context) => {
  if (input.kind === 'note' && (input.dueDate !== '' || input.state !== 'open')) {
    context.addIssue({ code: 'custom', path: ['kind'], message: 'Notes do not have a due date or completion state.' });
  }
});

export const activityEvent = z.object({
  id: applicationId,
  applicationId,
  kind: z.enum(activityKinds),
  summary: z.string().min(1).max(1000),
  occurredAt: z.string().datetime(),
}).strict();

export type InterviewInput = z.infer<typeof interviewInput>;
export type EntryInput = z.infer<typeof entryInput>;
export type ActivityEvent = z.infer<typeof activityEvent>;
export type Interview = InterviewInput & {
  id: string; applicationId: string; startsAt: string; createdAt: string; updatedAt: string;
};
export type ApplicationEntry = EntryInput & {
  id: string; applicationId: string; createdAt: string; updatedAt: string;
};
export interface ActivityBundle {
  events: ActivityEvent[];
  interviews: Interview[];
  entries: ApplicationEntry[];
}
export interface DashboardData {
  applications: Application[];
  interviews: Interview[];
  entries: ApplicationEntry[];
}
export interface ActivityApi {
  dashboard(): Promise<Result<DashboardData>>;
  forApplication(applicationId: string): Promise<Result<ActivityBundle>>;
  createInterview(applicationId: string, input: InterviewInput): Promise<Result<Interview>>;
  updateInterview(applicationId: string, id: string, input: InterviewInput): Promise<Result<Interview>>;
  createEntry(applicationId: string, input: EntryInput): Promise<Result<ApplicationEntry>>;
  updateEntry(applicationId: string, id: string, input: EntryInput): Promise<Result<ApplicationEntry>>;
  removeEntry(applicationId: string, id: string): Promise<Result<null>>;
}

export function emptyInterview(): InterviewInput {
  return {
    title: '', localDate: '', localTime: '', timeZone: defaultInterviewTimeZone(),
    utcOffset: currentUtcOffset(), status: 'scheduled', round: '', notes: '',
  };
}

export function emptyEntry(): EntryInput {
  return { kind: 'note', title: '', body: '', dueDate: '', state: 'open' };
}

export function getInterviewInput(record: Interview): InterviewInput {
  const { id: _id, applicationId: _applicationId, startsAt: _startsAt,
    createdAt: _createdAt, updatedAt: _updatedAt, ...input } = record;
  return interviewFields.parse(input);
}

export function getEntryInput(record: ApplicationEntry): EntryInput {
  const { id: _id, applicationId: _applicationId,
    createdAt: _createdAt, updatedAt: _updatedAt, ...input } = record;
  return entryInput.parse(input);
}

export const entryKindLabels = { note: 'Personal note', nextStep: 'Next step', followUp: 'Follow-up' } as const;

export function hasInterviewScheduleChanged(first: InterviewInput, second: InterviewInput): boolean {
  return first.localDate !== second.localDate || first.localTime !== second.localTime
    || first.timeZone !== second.timeZone || first.utcOffset !== second.utcOffset;
}
