import { z } from 'zod';
import { aiConfiguration, type AiResult } from './aiSettings';
import { applicationId } from './application';

const resumeText = z.string().max(60000).refine(
  (value) => value.trim().length > 0,
  'Resume text is required.',
);
const jobPosition = z.string().max(200);
const jobRequirements = z.string().max(30000);
const jobDescription = z.string().max(30000);

const resumePreviewContext = z.object({
  configuration: aiConfiguration,
  settingsRevision: z.uuid(),
  masterId: z.uuid().nullable(),
  masterRevision: z.number().int().positive().nullable(),
  resumeText,
  position: jobPosition,
  positionRequirement: jobRequirements,
  jobDescription,
}).strict().refine(
  (value) => (value.masterId === null) === (value.masterRevision === null),
  { message: 'Master identity is incomplete.', path: ['masterRevision'] },
);

const resumeRequestFields = {
  applicationId,
  masterId: z.uuid().nullable(),
  masterRevision: z.number().int().positive().nullable(),
  resumeText,
  includePosition: z.boolean(),
  includeRequirements: z.boolean(),
  includeJobDescription: z.boolean(),
  consentConfirmed: z.literal(true),
  previewContext: resumePreviewContext,
};

export const tailoringFitContext = z.object({
  strengths: z.array(z.string().trim().min(1).max(400)).max(5),
  gaps: z.array(z.string().trim().min(1).max(400)).max(5),
}).strict();
export type TailoringFitContext = z.infer<typeof tailoringFitContext>;
const tailoringContextFields = {
  fitContext: tailoringFitContext.nullable().optional(),
  focusInstructions: z.string().max(2000).optional(),
};
const tailoringPreviewContext = z.object({
  ...resumePreviewContext.shape,
  ...tailoringContextFields,
}).strict().refine(
  (value) => (value.masterId === null) === (value.masterRevision === null),
  { message: 'Master identity is incomplete.', path: ['masterRevision'] },
);
export const tailorResumeRequest = z.object({
  ...resumeRequestFields,
  ...tailoringContextFields,
  includeFitAssessment: z.boolean().optional(),
  previewContext: tailoringPreviewContext,
}).strict().refine(
  (value) => !value.includeFitAssessment || value.fitContext !== null && value.fitContext !== undefined,
  { message: 'Fit assessment context is unavailable.', path: ['fitContext'] },
);
export type TailorResumeRequest = z.infer<typeof tailorResumeRequest>;

export const fitAssessmentRequest = z.object({
  ...resumeRequestFields,
  masterResumeText: resumeText.optional(),
  focusInstructions: z.string().max(2000).optional(),
  previewContext: z.object({ ...resumePreviewContext.shape, masterResumeText: resumeText.optional(), focusInstructions: z.string().max(2000).optional() }).strict().refine(
    value => (value.masterId === null) === (value.masterRevision === null),
    { message: 'Master identity is incomplete.', path: ['masterRevision'] },
  ),
  masterId: z.uuid(),
  masterRevision: z.number().int().positive(),
}).strict().refine(
  (value) => value.includeRequirements || value.includeJobDescription,
  {
    message: 'Include the saved position requirements or job description for fit assessment.',
    path: ['includeJobDescription'],
  },
);
export type FitAssessmentRequest = z.infer<typeof fitAssessmentRequest>;

const suggestionDetail = z.string().trim().min(1).max(500);
const suggestionTitle = z.string().trim().min(1).max(160);
const replacementText = z.string().min(1).max(1000).refine(value => value.trim().length > 0);
const addTailoringSuggestionSchema = z.object({
  action: z.literal('add'),
  title: suggestionTitle,
  detail: suggestionDetail,
  targetText: z.null(),
  replacementText,
}).strict();
const rewriteTailoringSuggestionSchema = z.object({
  action: z.literal('rewrite'),
  title: suggestionTitle,
  detail: suggestionDetail,
  targetText: z.string().min(1).max(1000),
  replacementText,
}).strict();
const removeTailoringSuggestionSchema = z.object({
  action: z.literal('remove'),
  title: suggestionTitle,
  detail: suggestionDetail,
  targetText: z.string().min(1).max(1000),
  replacementText: z.null(),
}).strict();

export const tailorResumeModelOutput = z.object({
  suggestions: z.array(z.discriminatedUnion('action', [
    addTailoringSuggestionSchema,
    rewriteTailoringSuggestionSchema,
    removeTailoringSuggestionSchema,
  ])).max(6),
}).strict();
export type TailorResumeModelSuggestion = z.infer<typeof tailorResumeModelOutput>['suggestions'][number];

// IDs are assigned by the app. Keep UI actions separate from the model's JSON contract.
export type TailoringSuggestion =
  | { id: string; title?: string; action: 'Add'; detail: string; insertText: string }
  | { id: string; title?: string; action: 'Rewrite'; detail: string; find: string; replace: string }
  | { id: string; title?: string; action: 'Remove'; detail: string; line: string };

export interface TailorResumeResponse {
  suggestions: TailoringSuggestion[];
  providerLabel: string;
  model: string;
}

export const fitCategorySchema = z.object({
  label: z.string().trim().min(1).max(80),
  score: z.number().int().min(0).max(100),
  rationale: z.string().trim().min(1).max(400),
}).strict();
export const fitStrengthSchema = z.object({
  summary: z.string().trim().min(1).max(400),
  resumeExcerpt: z.string().trim().min(1).max(600),
  jobExcerpt: z.string().trim().min(1).max(600),
}).strict();
export const fitGapSchema = z.object({
  summary: z.string().trim().min(1).max(400),
  jobExcerpt: z.string().trim().min(1).max(600),
}).strict();

export const fitAssessmentModelOutput = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('insufficient'),
    reason: z.string().trim().min(1).max(500),
  }).strict(),
  z.object({
    status: z.literal('assessed'),
    categories: z.array(fitCategorySchema).length(3),
    strengths: z.array(fitStrengthSchema).max(5),
    gaps: z.array(fitGapSchema).max(5),
  }).strict(),
]);
export type FitCategory = z.infer<typeof fitCategorySchema>;
export type FitStrength = z.infer<typeof fitStrengthSchema>;
export type FitGap = z.infer<typeof fitGapSchema>;

export type FitAssessmentResponse =
  | {
    status: 'insufficient';
    reason: string;
    providerLabel: string;
    model: string;
  }
  | {
    status: 'assessed';
    overallScore: number;
    categories: FitCategory[];
    strengths: FitStrength[];
    gaps: FitGap[];
    providerLabel: string;
    model: string;
  };

export interface ResumeAiApi {
  tailorResume(request: TailorResumeRequest): Promise<AiResult<TailorResumeResponse>>;
  assessFit(request: FitAssessmentRequest): Promise<AiResult<FitAssessmentResponse>>;
  cancel(): Promise<AiResult<null>>;
}
