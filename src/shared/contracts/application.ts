import { z } from 'zod';

export const statuses = ['Backlog', 'Resume', 'Interview', 'Offer', 'Rejected', 'Discard'] as const;
export const interviewStages = ['HR', 'Behavioral', 'Technical'] as const;
export const locationCategories = ['Domestic', 'Overseas'] as const;
export const workModes = ['Remote', 'Onsite', 'Hybrid'] as const;
export const submissionRoutes = ['Company HR portal', 'Third-party recruitment site'] as const;
export const companyTypes = ['Consulting', 'In-house'] as const;
export const employmentTypes = ['Full-time', 'Part-time', 'Contractor'] as const;
export const languageOptions = ['Vietnamese', 'English', 'Japanese', 'Other'] as const;

function optionalChoice<T extends readonly [string, ...string[]]>(values: T) {
  return z.union([z.literal(''), z.enum(values)]);
}

const calendarDate = z.string().refine((value) => {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const parsed = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, 'Enter a valid calendar date.');

const applicationLink = z.string().max(2048).trim().refine((value) => {
  if (!value) return true;

  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}, 'Enter an absolute HTTPS URL without embedded credentials.');

export const applicationInput = z.object({
  position: z.string().trim().min(1, 'Position is required.').max(200),
  company: z.string().trim().min(1, 'Company is required.').max(200),
  status: z.enum(statuses),
  interviewStage: optionalChoice(interviewStages).default(''),
  location: z.string().max(300),
  locationCategory: optionalChoice(locationCategories),
  workMode: optionalChoice(workModes),
  submissionRoute: optionalChoice(submissionRoutes),
  applicationLink,
  appliedDate: calendarDate,
  deadline: calendarDate,
  companyType: optionalChoice(companyTypes),
  employmentType: optionalChoice(employmentTypes),
  requiredLanguages: z.array(z.enum(languageOptions)).max(4)
    .refine((languages) => new Set(languages).size === languages.length),
  positionRequirement: z.string().max(30000),
  jobDescription: z.string().max(30000),
}).strict();

export const applicationId = z.string().uuid();
export const statusFilter = z.union([z.literal('All'), z.enum(statuses)]);
export const updateApplicationRequest = z.object({
  id: applicationId,
  input: applicationInput,
}).strict();

export type ApplicationInput = z.infer<typeof applicationInput>;
export type Application = ApplicationInput & {
  id: string;
  createdAt: string;
  updatedAt: string;
};
export type StatusFilter = z.infer<typeof statusFilter>;
export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; code: 'VALIDATION' | 'STORAGE' | 'NOT_FOUND' | 'DENIED'; message: string };

export interface ApplicationApi {
  list(filter: StatusFilter): Promise<Result<Application[]>>;
  create(input: ApplicationInput): Promise<Result<Application>>;
  update(id: string, input: ApplicationInput): Promise<Result<Application>>;
  remove(id: string): Promise<Result<null>>;
}

export function emptyApplication(): ApplicationInput {
  return {
    position: '',
    company: '',
    status: 'Backlog',
    interviewStage: '',
    location: '',
    locationCategory: '',
    workMode: '',
    submissionRoute: '',
    applicationLink: '',
    appliedDate: '',
    deadline: '',
    companyType: '',
    employmentType: '',
    requiredLanguages: [],
    positionRequirement: '',
    jobDescription: '',
  };
}

export function getApplicationInput(application: Application): ApplicationInput {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...input } = application;
  return applicationInput.parse(input);
}
