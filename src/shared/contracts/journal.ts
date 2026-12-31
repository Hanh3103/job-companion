import { z } from 'zod';
import { addJournalDays, isCivilDate, isJournalDate, journalMonday } from './journalCalendar';

const boundedText = (limit: number) => z.string().refine(value => Array.from(value).length <= limit, 'Text exceeds the displayed character limit.');
export const journalTitle = boundedText(200);
export const journalEvidence = boundedText(1000);
export const journalNote = boundedText(8000);
export const journalDate = z.string().refine(isJournalDate, 'Enter a valid calendar date.');
const civilDate = z.string().refine(isCivilDate, 'Enter a valid calendar bound.');
const uuid = z.string().uuid();
const revision = z.number().int().nonnegative();
export const assignmentSchema = z.object({ id: uuid, title: journalTitle }).strict().nullable();
export type JournalAssignment = z.infer<typeof assignmentSchema>;
/** Services require date-resolved positions for new content; nullable legacy assignments remain readable. */
export const requiredAssignmentSchema = assignmentSchema.refine(value => value !== null, 'Choose a position.');

export const weekNoteFields = [
  ['beyondRole', 'Beyond my role', 'Mentoring, cross-team initiatives, or ownership outside your core scope...'],
  ['feedback', 'Feedback received', 'Praise, coaching, or peer review comments worth saving...'],
  ['problemSolved', 'Problem solved', 'Blockers unblocked, incidents resolved, or root causes fixed...'],
  ['learned', 'Learned or certified', 'New skills, courses, certifications, or technical deep-dives...'],
  ['nextFocus', "Next week's focus", 'Top 1–2 priorities to move forward next week...'],
] as const;
export const reflectionFields = [
  ['previousGoals', 'Goals from last review', 'What you committed to in your last review...'],
  ['nextResponsibilities', 'Responsibilities at the next level', 'Scope, architecture, or leadership you already operate at...'],
  ['feedback', 'Feedback from others', 'Peer, PM, or manager quotes...'],
  ['improving', 'Area I am improving', 'Growth area and concrete actions taken...'],
  ['nextGoals', 'Goals for next year', 'High-leverage outcomes you will own at the next level...'],
] as const;
export const talkingFields = [
  ['open', 'Open', 'How you frame the conversation...'],
  ['evidence', 'Evidence', '2–3 strongest proof points...'],
  ['ask', 'Ask', 'Clear, direct promotion request...'],
  ['ifNotYet', 'If not yet', 'What specific gap and timeline to agree on...'],
  ['close', 'Close', 'Next step and follow-up summary...'],
] as const;
export const weekNotesSchema = z.object({ beyondRole: journalNote, feedback: journalNote, problemSolved: journalNote, learned: journalNote, nextFocus: journalNote }).strict();
export const reflectionsSchema = z.object({ previousGoals: journalNote, nextResponsibilities: journalNote, feedback: journalNote, improving: journalNote, nextGoals: journalNote }).strict();
export const talkingSchema = z.object({ open: journalNote, evidence: journalNote, ask: journalNote, ifNotYet: journalNote, close: journalNote }).strict();
const dayInputFields = {
  date: journalDate,
  position: assignmentSchema,
  promotionPoint: z.boolean(),
  done: journalNote,
  proof: journalEvidence,
  blocker: journalEvidence,
};
const dayInputBaseSchema = z.object(dayInputFields).strict();
function requireDone(value: z.infer<typeof dayInputBaseSchema>, context: z.RefinementCtx): void {
  if (!value.done.trim()) context.addIssue({ code: 'custom', message: 'Please enter what you got done before saving.', path: ['done'] });
}
/** A written daily entry always needs accomplishment text. */
export const dayInputSchema = dayInputBaseSchema.superRefine(requireDone);
/** Storage also holds a promotion-only marker for a starred day not written yet. */
export const savedDayInputSchema = dayInputBaseSchema.superRefine((value, context) => {
  if (!value.done.trim() && !value.promotionPoint) requireDone(value, context);
});
export const resultSchema = z.object({
  /** Only a deliberate evidence-position choice bypasses date-based attribution. */
  positionOverride: z.boolean().optional(),
  id: uuid.nullable(),
  storageKey: z.string().min(1).max(1000).optional(),
  date: journalDate,
  position: assignmentSchema,
  action: journalEvidence.refine(value => Boolean(value.trim()), 'What I did is required.'),
  impact: journalEvidence,
  proof: journalEvidence,
  starred: z.boolean(),
}).strict();
export const weekInputSchema = z.object({
  monday: journalDate.refine(value => isJournalDate(value) && journalMonday(value) === value, 'Choose a Monday.'),
  position: assignmentSchema,
  results: z.array(resultSchema),
  notes: weekNotesSchema,
}).strict().superRefine((value, context) => {
  if (!value.results.length && !Object.values(value.notes).some(note => note.trim())) {
    context.addIssue({ code: 'custom', message: 'Add a result or a weekly note before saving.', path: ['notes'] });
  }
  if (!isJournalDate(value.monday)) return;
  const end = addJournalDays(value.monday, 6);
  value.results.forEach((result, index) => {
    if (result.date < value.monday || result.date > end) context.addIssue({ code: 'custom', message: 'Evidence date must be inside this week.', path: ['results', index, 'date'] });
  });
});
export const achievementSchema = z.object({
  positionOverride: z.boolean().optional(),
  id: uuid.nullable(),
  storageKey: z.string().min(1).max(1000).optional(),
  date: journalDate,
  position: assignmentSchema,
  achievement: journalEvidence.refine(value => Boolean(value.trim()), 'Achievement is required.'),
  impact: journalEvidence,
  skill: journalEvidence,
  /** Saved provenance label, for example the starred recap a draft came from. */
  source: journalTitle.optional(),
}).strict();
export const reviewPositionSectionSchema = z.object({ position: assignmentSchema, reflections: reflectionsSchema, talking: talkingSchema }).strict();
export const reviewInputSchema = z.object({
  from: journalDate,
  to: journalDate,
  currentRole: journalTitle,
  targetRole: journalTitle,
  achievements: z.array(achievementSchema).max(100),
  reflections: reflectionsSchema,
  talking: talkingSchema,
  positionSections: z.array(reviewPositionSectionSchema).max(100).optional(),
}).strict().superRefine((value, context) => {
  const scopes = new Set<string>();
  value.positionSections?.forEach((section, index) => {
    const scope = section.position?.id ?? 'unassigned';
    if (scopes.has(scope)) context.addIssue({ code: 'custom', message: 'Only one notes section is allowed per position.', path: ['positionSections', index, 'position'] });
    scopes.add(scope);
  });
  if (value.from > value.to) context.addIssue({ code: 'custom', message: 'From must be on or before To.', path: ['to'] });
  if (!value.currentRole.trim() && !value.targetRole.trim() && !value.achievements.length
    && !Object.values(value.reflections).some(text => text.trim()) && !Object.values(value.talking).some(text => text.trim())
    && !value.positionSections?.some(section => [...Object.values(section.reflections), ...Object.values(section.talking)].some(text => text.trim()))) {
    context.addIssue({ code: 'custom', message: 'Add meaningful summary content before saving.', path: ['currentRole'] });
  }
});
export const positionInputSchema = z.object({
  title: journalTitle.refine(value => Boolean(value.trim()), 'Please enter both a position title and start date.'),
  start: journalDate,
  targetRole: journalTitle,
}).strict();
export type DayInput = z.infer<typeof dayInputSchema>;
export type WeekInput = z.infer<typeof weekInputSchema>;
export type ReviewInput = z.infer<typeof reviewInputSchema>;
export type PositionInput = z.infer<typeof positionInputSchema>;
export type JournalKind = 'day' | 'week' | 'review';
export type JournalRecord<T> = { key: string; revision: number; createdAt: string; updatedAt: string; input: T | null };
export type JournalDay = JournalRecord<DayInput>;
export type JournalWeek = JournalRecord<WeekInput>;
export type JournalReview = JournalRecord<ReviewInput>;
export type JournalPosition = PositionInput & { id: string; end: string | null; createdAt: string; updatedAt: string };
export type PositionTimeline = { revision: number; positions: JournalPosition[] };
export type JournalResult<T> = { ok: true; data: T } | { ok: false; code: 'VALIDATION' | 'STORAGE' | 'READ_FAILED' | 'ROLLED_BACK' | 'UNKNOWN' | 'CONFLICT' | 'NOT_FOUND' | 'DENIED'; message: string };
export const recordRequestSchema = z.object({ kind: z.enum(['day', 'week', 'review']), key: z.string().max(100) }).strict();
export const listRequestSchema = z.object({
  kind: z.enum(['day', 'week', 'review']), before: z.union([z.literal(''), civilDate]),
  offset: z.number().int().min(0).max(1000000),
  purpose: z.enum(['saved', 'history', 'window']).optional(),
  excludeKey: z.union([z.literal(''), uuid]).optional(),
  from: civilDate.optional(), to: civilDate.optional(),
}).strict().refine(value => value.purpose !== 'window' || Boolean(value.from && value.to && value.from <= value.to), 'Choose a valid window.');
export type RecordRequest = z.infer<typeof recordRequestSchema>;
export type ListRequest = z.infer<typeof listRequestSchema>;
const mutation = { operationId: uuid, expectedRevision: revision };
export const saveDaySchema = z.object({ ...mutation, input: savedDayInputSchema }).strict();
export const saveWeekSchema = z.object({ ...mutation, input: weekInputSchema }).strict();
export const saveReviewSchema = z.object({ ...mutation, key: uuid.nullable(), input: reviewInputSchema }).strict();
export const deleteDaySchema = z.object({ ...mutation, date: journalDate }).strict();
export const positionPreviewSchema = z.object({ input: positionInputSchema, closeId: uuid.nullable(), expectedRevision: revision }).strict();
export const positionUpdateInputSchema = positionInputSchema.extend({ end: journalDate.nullable() }).strict().refine(value => value.end === null || value.end >= value.start, { message: 'End date must be on or after Start date.', path: ['end'] });
export type PositionUpdateInput = z.infer<typeof positionUpdateInputSchema>;
export const positionUpdateSchema = z.object({ ...mutation, id: uuid, input: positionUpdateInputSchema }).strict();
export const positionConfirmSchema = z.object({ token: uuid, operationId: uuid }).strict();
export type PositionPlan = { token: string; revision: number; input: PositionInput; close: { id: string; title: string; start: string; end: string } | null; overlaps: JournalPosition[] };
export type SavedJournalRecord = JournalDay | JournalWeek | JournalReview;
export type JournalReceipt = { kind: JournalKind | 'positions'; key: string; revision: number; record?: SavedJournalRecord | null; timeline?: PositionTimeline };
export const operationRequestSchema = z.object({ operationId: uuid }).strict();
export type OperationState = { status: 'absent' } | { status: 'committed'; receipt: JournalReceipt };
export const sourceRequestSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('week'), monday: civilDate }).strict(),
  z.object({ kind: z.literal('review'), from: journalDate, to: journalDate, filter: z.union([z.literal('all'), z.literal('unassigned'), uuid]) }).strict(),
]);
export type JournalSources = { records: number; items: number; weekdays: number; weekends: number; inventoryTruncated: boolean; revisions: { kind: JournalKind; key: string; revision: number; itemId: string | null; date: string; position: JournalAssignment }[] };
export const journalWindowActionSchema = z.object({ token: uuid, kind: z.enum(['close', 'reload']) }).strict();
export type JournalWindowAction = z.infer<typeof journalWindowActionSchema>;
export const journalWindowStateSchema = z.object({ active: z.boolean(), dirty: z.boolean(), busy: z.boolean() }).strict();
export const journalWindowResolutionSchema = z.object({ token: uuid, allow: z.boolean() }).strict();
export interface JournalApi {
  operation(request: z.infer<typeof operationRequestSchema>): Promise<JournalResult<OperationState>>;
  sources(request: z.infer<typeof sourceRequestSchema>): Promise<JournalResult<JournalSources>>;
  setWindowState(request: z.infer<typeof journalWindowStateSchema>): Promise<void>;
  resolveWindowAction(request: z.infer<typeof journalWindowResolutionSchema>): Promise<{ accepted: boolean }>;
  requestReload(): Promise<void>;
  onWindowAction(listener: (action: JournalWindowAction) => void): () => void;
  get(request: RecordRequest): Promise<JournalResult<JournalDay | JournalWeek | JournalReview | null>>;
  list(request: ListRequest): Promise<JournalResult<{ records: (JournalDay | JournalWeek | JournalReview)[]; hasMore: boolean }>>;
  saveDay(request: z.infer<typeof saveDaySchema>): Promise<JournalResult<JournalReceipt>>;
  saveWeek(request: z.infer<typeof saveWeekSchema>): Promise<JournalResult<JournalReceipt>>;
  saveReview(request: z.infer<typeof saveReviewSchema>): Promise<JournalResult<JournalReceipt>>;
  deleteDay(request: z.infer<typeof deleteDaySchema>): Promise<JournalResult<JournalReceipt>>;
  positions(): Promise<JournalResult<PositionTimeline>>;
  previewPosition(request: z.infer<typeof positionPreviewSchema>): Promise<JournalResult<PositionPlan>>;
  confirmPosition(request: z.infer<typeof positionConfirmSchema>): Promise<JournalResult<JournalReceipt>>;
  updatePosition(request: z.infer<typeof positionUpdateSchema>): Promise<JournalResult<JournalReceipt>>;
}
export const journalChannels = {
  operation: 'journal:operation', sources: 'journal:sources', windowState: 'journal:window-state', windowAction: 'journal:window-action', resolveWindow: 'journal:resolve-window', requestReload: 'journal:request-reload',
  get: 'journal:get', list: 'journal:list', saveDay: 'journal:save-day', saveWeek: 'journal:save-week',
  saveReview: 'journal:save-review', deleteDay: 'journal:delete-day', positions: 'journal:positions',
  previewPosition: 'journal:preview-position', confirmPosition: 'journal:confirm-position', updatePosition: 'journal:update-position',
} as const;
