import { z } from 'zod';
import { applicationId, interviewStages, type Result } from './application';

export const interviewRounds = interviewStages;
export type InterviewRound = (typeof interviewRounds)[number];

export const manualInterviewStatuses = [
  'Not scheduled',
  'Preparing',
  'Coming up',
  'Passed',
  'Failed',
] as const;
export type ManualInterviewStatus = (typeof manualInterviewStatuses)[number];

export const autoInterviewStatuses = [
  'Coming up',
  'Completed',
  'Scheduled time passed',
  'Canceled',
  'Not scheduled',
] as const;
export type AutoInterviewStatus = (typeof autoInterviewStatuses)[number];

export const interviewRound = z.enum(interviewRounds);
export const manualInterviewStatus = z.enum(manualInterviewStatuses);

export const interviewProgressInput = z.object({
  HR: manualInterviewStatus.nullable().optional(),
  Behavioral: manualInterviewStatus.nullable().optional(),
  Technical: manualInterviewStatus.nullable().optional(),
}).strict();
export type InterviewProgress = z.infer<typeof interviewProgressInput>;

const notesText = z.string().max(10000);
export const prepNotesInput = z.object({
  questionsToAsk: notesText,
  talkingPoints: notesText,
}).strict();
export type PrepNotesInput = z.infer<typeof prepNotesInput>;

export const practiceAnswerInput = z.object({
  situation: notesText,
  task: notesText,
  action: notesText,
  result: notesText,
}).strict();
export type PracticeAnswerInput = z.infer<typeof practiceAnswerInput>;

export const questionSources = ['builtin', 'personal'] as const;
export type QuestionSource = (typeof questionSources)[number];

export const builtinQuestionIds = [
  'builtin-hr-tell-me-about-yourself',
  'builtin-hr-know-the-company',
  'builtin-behavioral-challenge',
  'builtin-behavioral-teamwork',
  'builtin-technical-approach',
  'builtin-technical-decision',
] as const;
export type BuiltinQuestionId = (typeof builtinQuestionIds)[number];
export const builtinQuestionId = z.enum(builtinQuestionIds);

export interface BuiltinInterviewQuestion {
  readonly id: BuiltinQuestionId;
  readonly round: InterviewRound;
  readonly prompt: string;
}

/** Static local source content; built-ins are never inserted into personal question rows. */
export const builtinInterviewQuestions: readonly BuiltinInterviewQuestion[] = [
  {
    id: 'builtin-hr-tell-me-about-yourself',
    round: 'HR',
    prompt: 'Tell me about yourself and why you are interested in this role.',
  },
  {
    id: 'builtin-hr-know-the-company',
    round: 'HR',
    prompt: 'What do you know about our company and this position?',
  },
  {
    id: 'builtin-behavioral-challenge',
    round: 'Behavioral',
    prompt: 'Describe a time you handled a difficult challenge at work and what you learned.',
  },
  {
    id: 'builtin-behavioral-teamwork',
    round: 'Behavioral',
    prompt: 'Tell me about a time you worked with others to reach a shared goal.',
  },
  {
    id: 'builtin-technical-approach',
    round: 'Technical',
    prompt: 'Walk me through how you would approach a technical problem or task from start to finish.',
  },
  {
    id: 'builtin-technical-decision',
    round: 'Technical',
    prompt: 'Describe a technical decision you made and the trade-offs you considered.',
  },
];

export const personalQuestionInput = z.object({
  round: interviewRound,
  prompt: z.string().trim().min(1, 'Question is required.').max(500),
}).strict();
export type PersonalQuestionInput = z.infer<typeof personalQuestionInput>;

export const personalQuestionSchema = personalQuestionInput.extend({
  id: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
}).strict();
export type PersonalQuestion = z.infer<typeof personalQuestionSchema>;

export type PrepNotes = PrepNotesInput & { updatedAt: string };

export type PracticeAnswer = PracticeAnswerInput & {
  applicationId: string;
  source: QuestionSource;
  questionId: string;
  updatedAt: string;
};

export function isBuiltinQuestionId(value: string): value is BuiltinQuestionId {
  return (builtinQuestionIds as readonly string[]).includes(value);
}

export const practiceQuestionKey = (source: QuestionSource, questionId: string): string => `${source}:${questionId}`;

export function validateQuestionRef(value: { source: QuestionSource; questionId: string }): boolean {
  return value.source === 'builtin'
    ? isBuiltinQuestionId(value.questionId)
    : z.string().uuid().safeParse(value.questionId).success;
}

export const interviewProgressSaveRequest = z.object({
  applicationId,
  round: interviewRound,
  status: manualInterviewStatus.nullable(),
}).strict();

export const interviewNotesRequest = z.object({
  applicationId,
  round: interviewRound,
}).strict();

export const interviewNotesSaveRequest = z.object({
  applicationId,
  round: interviewRound,
  input: prepNotesInput,
}).strict();

export const personalQuestionUpdateRequest = z.object({
  id: z.string().uuid(),
  input: personalQuestionInput,
}).strict();

export const practiceAnswerGetRequest = z.object({
  applicationId,
  source: z.enum(questionSources),
  questionId: z.string().min(1).max(100),
}).strict().refine(validateQuestionRef, {
  message: 'Invalid practice question.',
  path: ['questionId'],
});

export const practiceAnswerSaveRequest = z.object({
  applicationId,
  source: z.enum(questionSources),
  questionId: z.string().min(1).max(100),
  input: practiceAnswerInput,
}).strict().refine(validateQuestionRef, {
  message: 'Invalid practice question.',
  path: ['questionId'],
});

export interface InterviewPrepApi {
  getProgress(applicationId: string): Promise<Result<InterviewProgress>>;
  saveProgress(
    applicationId: string,
    round: InterviewRound,
    status: ManualInterviewStatus | null,
  ): Promise<Result<InterviewProgress>>;
  getNotes(applicationId: string, round: InterviewRound): Promise<Result<PrepNotes | null>>;
  saveNotes(applicationId: string, round: InterviewRound, input: PrepNotesInput): Promise<Result<PrepNotes>>;
  listQuestions(): Promise<Result<PersonalQuestion[]>>;
  createQuestion(input: PersonalQuestionInput): Promise<Result<PersonalQuestion>>;
  updateQuestion(id: string, input: PersonalQuestionInput): Promise<Result<PersonalQuestion>>;
  removeQuestion(id: string): Promise<Result<null>>;
  getAnswer(
    applicationId: string,
    source: QuestionSource,
    questionId: string,
  ): Promise<Result<PracticeAnswer | null>>;
  saveAnswer(
    applicationId: string,
    source: QuestionSource,
    questionId: string,
    input: PracticeAnswerInput,
  ): Promise<Result<PracticeAnswer>>;
}

export function emptyProgress(): InterviewProgress {
  return {};
}

export function emptyPrepNotes(): PrepNotesInput {
  return { questionsToAsk: '', talkingPoints: '' };
}

export function emptyPracticeAnswer(): PracticeAnswerInput {
  return { situation: '', task: '', action: '', result: '' };
}
