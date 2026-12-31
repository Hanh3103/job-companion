import { z } from 'zod';
import { aiConfiguration } from './aiSettings';
import { applicationId, type Application } from './application';
import {
  builtinInterviewQuestions,
  interviewRound,
  questionSources,
  validateQuestionRef,
  type BuiltinQuestionId,
  type InterviewRound,
  type QuestionSource,
} from './interviewPrep';

export const questionCategories = [
  'Behavioral',
  'Technical',
  'System Design',
  'HR & Culture',
] as const;
export type QuestionCategory = (typeof questionCategories)[number];
export const questionCategory = z.enum(questionCategories);

export const tailoringFrameworks = [
  'Auto',
  'STAR',
  'STAR-L',
  'CAR',
  'PAR',
  'SOAR',
  'CARL',
  'PREP',
  'Metrics & scale',
  'Cross-team ownership',
] as const;
export type TailoringFramework = (typeof tailoringFrameworks)[number];
export const tailoringFramework = z.enum(tailoringFrameworks);

export const answerVariantOrigins = ['manual', 'ai'] as const;
export type AnswerVariantOrigin = (typeof answerVariantOrigins)[number];
export const answerVariantOrigin = z.enum(answerVariantOrigins);

export const builtinCategoryById: Record<BuiltinQuestionId, QuestionCategory> = {
  'builtin-hr-tell-me-about-yourself': 'HR & Culture',
  'builtin-hr-know-the-company': 'HR & Culture',
  'builtin-behavioral-challenge': 'Behavioral',
  'builtin-behavioral-teamwork': 'Behavioral',
  'builtin-technical-approach': 'Technical',
  'builtin-technical-decision': 'Technical',
};

export function categoryToRound(category: QuestionCategory): InterviewRound {
  switch (category) {
    case 'HR & Culture':
      return 'HR';
    case 'Behavioral':
      return 'Behavioral';
    case 'Technical':
    case 'System Design':
      return 'Technical';
  }
}

export function roundToDefaultCategory(round: InterviewRound): QuestionCategory {
  switch (round) {
    case 'HR':
      return 'HR & Culture';
    case 'Behavioral':
      return 'Behavioral';
    case 'Technical':
      return 'Technical';
  }
}

export function getBuiltinQuestionsWithCategory(): readonly {
  id: BuiltinQuestionId;
  round: InterviewRound;
  category: QuestionCategory;
  prompt: string;
}[] {
  return builtinInterviewQuestions.map((question) => ({
    ...question,
    category: builtinCategoryById[question.id],
  }));
}

const invalidQuestionRefMessage = 'Invalid question reference.';

export const questionRefSchema = z.object({
  source: z.enum(questionSources),
  questionId: z.string().min(1).max(100),
}).strict().refine(validateQuestionRef, {
  message: invalidQuestionRefMessage,
  path: ['questionId'],
});
export type QuestionRef = z.infer<typeof questionRefSchema>;

export const masterAnswerSaveRequest = z.object({
  source: z.enum(questionSources),
  questionId: z.string().min(1).max(100),
  content: z.string().max(40000),
  expectedRevision: z.uuid().nullable().optional(),
}).strict().refine(validateQuestionRef, {
  message: invalidQuestionRefMessage,
  path: ['questionId'],
});
export type MasterAnswerSaveRequest = z.infer<typeof masterAnswerSaveRequest>;

export interface MasterAnswer {
  source: QuestionSource;
  questionId: string;
  content: string;
  revision: string;
  updatedAt: string;
}

export const bankQuestionCreateRequest = z.object({
  category: questionCategory,
  prompt: z.string().trim().min(1, 'Question is required.').max(500),
  masterAnswer: z.string().max(40000).optional(),
}).strict();
export type BankQuestionCreateRequest = z.infer<typeof bankQuestionCreateRequest>;

export const bankQuestionUpdateRequest = z.object({
  id: z.uuid(),
  category: questionCategory,
  prompt: z.string().trim().min(1, 'Question is required.').max(500),
}).strict();
export type BankQuestionUpdateRequest = z.infer<typeof bankQuestionUpdateRequest>;

export interface QuestionSummary {
  source: QuestionSource;
  id: string;
  round: InterviewRound;
  category: QuestionCategory;
  prompt: string;
  createdAt: string | null;
  updatedAt: string | null;
  masterAnswer: MasterAnswer | null;
  variantCount: number;
}

export interface QuestionDeleteImpact {
  hasMasterAnswer: boolean;
  variantCount: number;
  mockDraftCount: number;
  practiceAnswerCount: number;
}

export const answerVariantSaveRequest = z.object({
  applicationId,
  round: interviewRound,
  source: z.enum(questionSources),
  questionId: z.string().min(1).max(100),
  framework: z.string().trim().min(1).max(60),
  resolvedFramework: z.string().trim().min(1).max(60).optional(),
  origin: answerVariantOrigin,
  content: z.string().trim().min(1, 'Answer text is required.').max(40000),
  expectedRevision: z.uuid().nullable().optional(),
  operationId: z.uuid().optional(),
}).strict().refine(validateQuestionRef, {
  message: invalidQuestionRefMessage,
  path: ['questionId'],
});
export type AnswerVariantSaveRequest = z.infer<typeof answerVariantSaveRequest>;

export interface AnswerVariant {
  applicationId: string;
  applicationPosition: string;
  applicationCompany: string;
  applicationStatus: Application['status'];
  round: InterviewRound;
  source: QuestionSource;
  questionId: string;
  framework: string;
  resolvedFramework: string;
  origin: AnswerVariantOrigin;
  content: string;
  revision: string;
  createdAt: string;
  updatedAt: string;
}

export const mockDraftRequest = z.object({
  applicationId,
  round: interviewRound,
  source: z.enum(questionSources),
  questionId: z.string().min(1).max(100),
}).strict().refine(validateQuestionRef, {
  message: invalidQuestionRefMessage,
  path: ['questionId'],
});
export type MockDraftRequest = z.infer<typeof mockDraftRequest>;

export const mockDraftSaveRequest = mockDraftRequest.extend({
  draftText: z.string().max(40000),
  tailoredText: z.string().max(40000),
  framework: z.string().trim().min(1).max(60),
  origin: answerVariantOrigin,
}).strict().refine(validateQuestionRef, {
  message: invalidQuestionRefMessage,
  path: ['questionId'],
});
export type MockDraftSaveRequest = z.infer<typeof mockDraftSaveRequest>;

export interface MockAnswerDraft {
  applicationId: string;
  round: InterviewRound;
  source: QuestionSource;
  questionId: string;
  draftText: string;
  tailoredText: string;
  framework: string;
  origin: AnswerVariantOrigin;
  updatedAt: string;
}

export const tailorAnswerRequest = z.object({
  applicationId,
  round: interviewRound,
  source: z.enum(questionSources),
  questionId: z.string().min(1).max(100),
  answerText: z.string().trim().min(1, 'Answer source text is required.').max(40000),
  framework: tailoringFramework,
  includePosition: z.boolean(),
  includeRequirements: z.boolean(),
  includeJobDescription: z.boolean(),
  consentConfirmed: z.literal(true),
  previewContext: z.object({
    configuration: aiConfiguration,
    settingsRevision: z.uuid(),
    questionPrompt: z.string().max(500),
    position: z.string().max(200),
    positionRequirement: z.string().max(30000),
    jobDescription: z.string().max(30000),
  }).strict(),
}).strict().refine(validateQuestionRef, {
  message: invalidQuestionRefMessage,
  path: ['questionId'],
});
export type TailorAnswerRequest = z.infer<typeof tailorAnswerRequest>;

export const tailorAnswerModelOutput = z.object({
  framework: z.string().trim().min(1).max(60),
  rationale: z.string().trim().min(1).max(600),
  tailoredAnswer: z.string().trim().min(1).max(40000),
  warnings: z.array(z.string().trim().min(1).max(300)).max(6),
}).strict();

export interface TailorAnswerResponse {
  framework: string;
  rationale: string;
  tailoredAnswer: string;
  warnings: string[];
  providerLabel: string;
  model: string;
}
