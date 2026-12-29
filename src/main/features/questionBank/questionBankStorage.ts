import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { applicationId as applicationIdSchema, statuses } from '../../../shared/contracts/application';
import {
  interviewRound,
  personalQuestionSchema,
  questionSources,
  type InterviewRound,
  type QuestionSource,
} from '../../../shared/contracts/interviewPrep';
import {
  answerVariantOrigin,
  answerVariantSaveRequest,
  bankQuestionCreateRequest,
  bankQuestionUpdateRequest,
  categoryToRound,
  getBuiltinQuestionsWithCategory,
  masterAnswerSaveRequest,
  mockDraftRequest,
  mockDraftSaveRequest,
  questionCategory,
  questionRefSchema,
  roundToDefaultCategory,
  type AnswerVariant,
  type AnswerVariantSaveRequest,
  type BankQuestionCreateRequest,
  type BankQuestionUpdateRequest,
  type MasterAnswer,
  type MasterAnswerSaveRequest,
  type MockAnswerDraft,
  type MockDraftRequest,
  type MockDraftSaveRequest,
  type QuestionCategory,
  type QuestionDeleteImpact,
  type QuestionSummary,
} from '../../../shared/contracts/questionBank';
import { OperationError } from '../../infrastructure/ipc/operationError';

function transaction<T>(db: DatabaseSync, operation: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function requireApplication(db: DatabaseSync, id: string): void {
  if (!db.prepare('SELECT id FROM applications WHERE id=?').get(id)) {
    throw new OperationError('NOT_FOUND', 'This application no longer exists.');
  }
}

const missingPersonalQuestionMessage = 'This personal question no longer exists.';
const variantSelectSql = 'SELECT v.application_id, a.data AS application_data, v.round, v.question_source, v.question_id, '
  + 'v.framework, v.resolved_framework, v.origin, v.content, v.revision, v.created_at, v.updated_at ';

function requireQuestionExists(db: DatabaseSync, source: QuestionSource, questionId: string): void {
  if (source === 'builtin') {
    const exists = getBuiltinQuestionsWithCategory().some((question) => question.id === questionId);
    if (!exists) throw new OperationError('NOT_FOUND', 'That built-in question could not be found.');
    return;
  }
  const row = db.prepare('SELECT id FROM personal_questions WHERE id=?').get(questionId);
  if (!row) throw new OperationError('NOT_FOUND', missingPersonalQuestionMessage);
}

const masterRowSchema = z.object({
  question_source: z.enum(questionSources),
  question_id: z.string(),
  content: z.string(),
  revision: z.string().uuid(),
  updated_at: z.string().datetime(),
});

const variantRowSchema = z.object({
  application_id: z.string().uuid(),
  application_data: z.string(),
  round: interviewRound,
  question_source: z.enum(questionSources),
  question_id: z.string(),
  framework: z.string(),
  resolved_framework: z.string(),
  origin: answerVariantOrigin,
  content: z.string(),
  revision: z.string().uuid(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

const mockDraftRowSchema = z.object({
  application_id: z.string().uuid(),
  round: interviewRound,
  question_source: z.enum(questionSources),
  question_id: z.string(),
  draft_text: z.string(),
  tailored_text: z.string(),
  framework: z.string(),
  origin: answerVariantOrigin,
  updated_at: z.string().datetime(),
});

function toMasterAnswer(row: unknown): MasterAnswer {
  const parsed = masterRowSchema.parse(row);
  return {
    source: parsed.question_source,
    questionId: parsed.question_id,
    content: parsed.content,
    revision: parsed.revision,
    updatedAt: parsed.updated_at,
  };
}

function toAnswerVariant(row: unknown): AnswerVariant {
  const parsed = variantRowSchema.parse(row);
  const appData = z.object({
    position: z.string(),
    company: z.string(),
    status: z.enum(statuses),
  }).parse(JSON.parse(parsed.application_data));
  return {
    applicationId: parsed.application_id,
    applicationPosition: appData.position,
    applicationCompany: appData.company,
    applicationStatus: appData.status,
    round: parsed.round,
    source: parsed.question_source,
    questionId: parsed.question_id,
    framework: parsed.framework,
    resolvedFramework: parsed.resolved_framework,
    origin: parsed.origin,
    content: parsed.content,
    revision: parsed.revision,
    createdAt: parsed.created_at,
    updatedAt: parsed.updated_at,
  };
}

export function listQuestionSummaries(db: DatabaseSync): QuestionSummary[] {
  const masters = new Map<string, MasterAnswer>();
  for (const row of db.prepare('SELECT question_source,question_id,content,revision,updated_at FROM master_answers').all()) {
    const master = toMasterAnswer(row);
    masters.set(`${master.source}:${master.questionId}`, master);
  }

  const variantCounts = new Map<string, number>();
  const countRow = z.object({ question_source: z.enum(questionSources), question_id: z.string(), count: z.number() });
  for (const row of db.prepare('SELECT question_source,question_id,COUNT(*) AS count FROM answer_variants GROUP BY question_source,question_id').all()) {
    const parsed = countRow.parse(row);
    variantCounts.set(`${parsed.question_source}:${parsed.question_id}`, parsed.count);
  }

  const categories = new Map<string, QuestionCategory>();
  const categoryRow = z.object({ question_id: z.string(), category: questionCategory });
  for (const row of db.prepare('SELECT question_id,category FROM personal_question_categories').all()) {
    const parsed = categoryRow.parse(row);
    categories.set(parsed.question_id, parsed.category);
  }

  const builtins: QuestionSummary[] = getBuiltinQuestionsWithCategory().map((question) => {
    const key = `builtin:${question.id}`;
    return {
      source: 'builtin',
      id: question.id,
      round: question.round,
      category: question.category,
      prompt: question.prompt,
      createdAt: null,
      updatedAt: null,
      masterAnswer: masters.get(key) ?? null,
      variantCount: variantCounts.get(key) ?? 0,
    };
  });

  const personalRows = db.prepare(
    'SELECT id,round,prompt,created_at AS createdAt,updated_at AS updatedAt FROM personal_questions ORDER BY created_at DESC,id',
  ).all();
  const personals: QuestionSummary[] = personalRows.map((row) => {
    const parsed = personalQuestionSchema.parse(row);
    const key = `personal:${parsed.id}`;
    return {
      source: 'personal',
      id: parsed.id,
      round: parsed.round,
      category: categories.get(parsed.id) ?? roundToDefaultCategory(parsed.round),
      prompt: parsed.prompt,
      createdAt: parsed.createdAt,
      updatedAt: parsed.updatedAt,
      masterAnswer: masters.get(key) ?? null,
      variantCount: variantCounts.get(key) ?? 0,
    };
  });

  return [...personals, ...builtins];
}

export function createBankQuestion(db: DatabaseSync, input: BankQuestionCreateRequest): QuestionSummary {
  const validated = bankQuestionCreateRequest.parse(input);
  const id = randomUUID();
  const round = categoryToRound(validated.category);
  const timestamp = new Date().toISOString();
  const masterContent = validated.masterAnswer?.trim() ? validated.masterAnswer : '';

  return transaction(db, () => {
    db.prepare(
      'INSERT INTO personal_questions(id,round,prompt,created_at,updated_at) VALUES(?,?,?,?,?)',
    ).run(id, round, validated.prompt, timestamp, timestamp);
    db.prepare(
      'INSERT INTO personal_question_categories(question_id,category) VALUES(?,?)',
    ).run(id, validated.category);

    let masterAnswer: MasterAnswer | null = null;
    if (masterContent) {
      const revision = randomUUID();
      db.prepare(
        'INSERT INTO master_answers(question_source,question_id,content,revision,updated_at) VALUES(?,?,?,?,?)',
      ).run('personal', id, masterContent, revision, timestamp);
      masterAnswer = {
        source: 'personal',
        questionId: id,
        content: masterContent,
        revision,
        updatedAt: timestamp,
      };
    }

    return {
      source: 'personal',
      id,
      round,
      category: validated.category,
      prompt: validated.prompt,
      createdAt: timestamp,
      updatedAt: timestamp,
      masterAnswer,
      variantCount: 0,
    };
  });
}

export function updateBankQuestion(db: DatabaseSync, input: BankQuestionUpdateRequest): QuestionSummary {
  const validated = bankQuestionUpdateRequest.parse(input);
  const round = categoryToRound(validated.category);
  const timestamp = new Date().toISOString();

  return transaction(db, () => {
    const existing = db.prepare('SELECT id FROM personal_questions WHERE id=?').get(validated.id);
    if (!existing) throw new OperationError('NOT_FOUND', missingPersonalQuestionMessage);
    db.prepare('UPDATE personal_questions SET round=?,prompt=?,updated_at=? WHERE id=?')
      .run(round, validated.prompt, timestamp, validated.id);
    db.prepare(
      'INSERT INTO personal_question_categories(question_id,category) VALUES(?,?) ' +
      'ON CONFLICT(question_id) DO UPDATE SET category=excluded.category',
    ).run(validated.id, validated.category);
    const updated = listQuestionSummaries(db).find(
      (item) => item.source === 'personal' && item.id === validated.id,
    );
    if (!updated) throw new OperationError('NOT_FOUND', missingPersonalQuestionMessage);
    return updated;
  });
}

export function getQuestionDeleteImpact(db: DatabaseSync, id: string): QuestionDeleteImpact {
  const validatedId = z.string().uuid().parse(id);
  const existing = db.prepare('SELECT id FROM personal_questions WHERE id=?').get(validatedId);
  if (!existing) throw new OperationError('NOT_FOUND', missingPersonalQuestionMessage);

  const countSchema = z.object({ count: z.number() });
  const masterRow = db.prepare(
    "SELECT COUNT(*) AS count FROM master_answers WHERE question_source='personal' AND question_id=?",
  ).get(validatedId);
  const variantRow = db.prepare(
    "SELECT COUNT(*) AS count FROM answer_variants WHERE question_source='personal' AND question_id=?",
  ).get(validatedId);
  const mockRow = db.prepare(
    "SELECT COUNT(*) AS count FROM mock_answer_drafts WHERE question_source='personal' AND question_id=?",
  ).get(validatedId);
  const practiceRow = db.prepare(
    "SELECT COUNT(*) AS count FROM practice_answers WHERE question_source='personal' AND question_id=?",
  ).get(validatedId);

  return {
    hasMasterAnswer: countSchema.parse(masterRow).count > 0,
    variantCount: countSchema.parse(variantRow).count,
    mockDraftCount: countSchema.parse(mockRow).count,
    practiceAnswerCount: countSchema.parse(practiceRow).count,
  };
}

export function removeBankQuestion(db: DatabaseSync, id: string): null {
  const validatedId = z.string().uuid().parse(id);
  return transaction(db, () => {
    const existing = db.prepare('SELECT id FROM personal_questions WHERE id=?').get(validatedId);
    if (!existing) throw new OperationError('NOT_FOUND', missingPersonalQuestionMessage);
    db.prepare("DELETE FROM master_answers WHERE question_source='personal' AND question_id=?").run(validatedId);
    db.prepare("DELETE FROM answer_variants WHERE question_source='personal' AND question_id=?").run(validatedId);
    db.prepare("DELETE FROM mock_answer_drafts WHERE question_source='personal' AND question_id=?").run(validatedId);
    db.prepare("DELETE FROM practice_answers WHERE question_source='personal' AND question_id=?").run(validatedId);
    db.prepare('DELETE FROM personal_question_categories WHERE question_id=?').run(validatedId);
    db.prepare('DELETE FROM personal_questions WHERE id=?').run(validatedId);
    return null;
  });
}

export function saveMasterAnswer(db: DatabaseSync, input: MasterAnswerSaveRequest): MasterAnswer | null {
  const validated = masterAnswerSaveRequest.parse(input);
  return transaction(db, () => {
    requireQuestionExists(db, validated.source, validated.questionId);
    const existingRow = db.prepare(
      'SELECT question_source,question_id,content,revision,updated_at FROM master_answers WHERE question_source=? AND question_id=?',
    ).get(validated.source, validated.questionId);
    const existing = existingRow ? toMasterAnswer(existingRow) : null;

    if (validated.expectedRevision !== undefined && (existing?.revision ?? null) !== validated.expectedRevision) {
      throw new OperationError('VALIDATION', 'This master answer changed elsewhere. Reload before saving.');
    }

    if (validated.content.trim().length === 0) {
      db.prepare('DELETE FROM master_answers WHERE question_source=? AND question_id=?')
        .run(validated.source, validated.questionId);
      return null;
    }

    const revision = randomUUID();
    const updatedAt = new Date().toISOString();
    db.prepare(
      'INSERT INTO master_answers(question_source,question_id,content,revision,updated_at) VALUES(?,?,?,?,?) ' +
      'ON CONFLICT(question_source,question_id) DO UPDATE SET content=excluded.content,revision=excluded.revision,updated_at=excluded.updated_at',
    ).run(validated.source, validated.questionId, validated.content, revision, updatedAt);

    return {
      source: validated.source,
      questionId: validated.questionId,
      content: validated.content,
      revision,
      updatedAt,
    };
  });
}

export function listAnswerVariantsForQuestion(
  db: DatabaseSync,
  source: QuestionSource,
  questionId: string,
): AnswerVariant[] {
  const ref = questionRefSchema.parse({ source, questionId });
  const rows = db.prepare(
    variantSelectSql +
    'FROM answer_variants v INNER JOIN applications a ON a.id = v.application_id ' +
    'WHERE v.question_source=? AND v.question_id=? ORDER BY v.updated_at DESC, v.application_id, v.round',
  ).all(ref.source, ref.questionId);
  return rows.map(toAnswerVariant);
}

export function saveAnswerVariant(db: DatabaseSync, input: AnswerVariantSaveRequest): AnswerVariant {
  const validated = answerVariantSaveRequest.parse(input);
  const resolvedFramework = validated.resolvedFramework ?? validated.framework;
  return transaction(db, () => {
    requireApplication(db, validated.applicationId);
    requireQuestionExists(db, validated.source, validated.questionId);

    const existingRow = db.prepare(
      'SELECT v.application_id, a.data AS application_data, v.round, v.question_source, v.question_id, ' +
      'v.framework, v.resolved_framework, v.origin, v.content, v.revision, v.created_at, v.updated_at, v.operation_id ' +
      'FROM answer_variants v INNER JOIN applications a ON a.id = v.application_id ' +
      'WHERE v.application_id=? AND v.round=? AND v.question_source=? AND v.question_id=?',
    ).get(validated.applicationId, validated.round, validated.source, validated.questionId);

    if (existingRow && typeof existingRow === 'object' && 'operation_id' in existingRow
      && validated.operationId && existingRow.operation_id === validated.operationId) {
      return toAnswerVariant(existingRow);
    }

    const existing = existingRow ? toAnswerVariant(existingRow) : null;
    if (validated.expectedRevision !== undefined && (existing?.revision ?? null) !== validated.expectedRevision) {
      throw new OperationError('VALIDATION', 'This saved variant changed elsewhere. Reload before replacing it.');
    }

    const now = new Date().toISOString();
    const createdAt = existing?.createdAt ?? now;
    const revision = randomUUID();
    db.prepare(
      'INSERT INTO answer_variants(application_id,round,question_source,question_id,framework,resolved_framework,origin,content,revision,operation_id,created_at,updated_at) ' +
      'VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(application_id,round,question_source,question_id) DO UPDATE SET ' +
      'framework=excluded.framework,resolved_framework=excluded.resolved_framework,origin=excluded.origin,' +
      'content=excluded.content,revision=excluded.revision,operation_id=excluded.operation_id,updated_at=excluded.updated_at',
    ).run(
      validated.applicationId,
      validated.round,
      validated.source,
      validated.questionId,
      validated.framework,
      resolvedFramework,
      validated.origin,
      validated.content,
      revision,
      validated.operationId ?? null,
      createdAt,
      now,
    );

    const saved = db.prepare(
      variantSelectSql +
      'FROM answer_variants v INNER JOIN applications a ON a.id = v.application_id ' +
      'WHERE v.application_id=? AND v.round=? AND v.question_source=? AND v.question_id=?',
    ).get(validated.applicationId, validated.round, validated.source, validated.questionId);
    if (!saved) throw new Error('Saved answer variant could not be read.');
    return toAnswerVariant(saved);
  });
}

export function getMockDraft(db: DatabaseSync, request: MockDraftRequest): MockAnswerDraft | null {
  const validated = mockDraftRequest.parse(request);
  requireApplication(db, validated.applicationId);
  const row = db.prepare(
    'SELECT application_id,round,question_source,question_id,draft_text,tailored_text,framework,origin,updated_at ' +
    'FROM mock_answer_drafts WHERE application_id=? AND round=? AND question_source=? AND question_id=?',
  ).get(validated.applicationId, validated.round, validated.source, validated.questionId);
  if (!row) return null;
  const parsed = mockDraftRowSchema.parse(row);
  return {
    applicationId: parsed.application_id,
    round: parsed.round,
    source: parsed.question_source,
    questionId: parsed.question_id,
    draftText: parsed.draft_text,
    tailoredText: parsed.tailored_text,
    framework: parsed.framework,
    origin: parsed.origin,
    updatedAt: parsed.updated_at,
  };
}

export function saveMockDraft(db: DatabaseSync, input: MockDraftSaveRequest): MockAnswerDraft {
  const validated = mockDraftSaveRequest.parse(input);
  return transaction(db, () => {
    requireApplication(db, validated.applicationId);
    requireQuestionExists(db, validated.source, validated.questionId);
    const updatedAt = new Date().toISOString();
    db.prepare(
      'INSERT INTO mock_answer_drafts(application_id,round,question_source,question_id,draft_text,tailored_text,framework,origin,updated_at) ' +
      'VALUES(?,?,?,?,?,?,?,?,?) ' +
      'ON CONFLICT(application_id,round,question_source,question_id) DO UPDATE SET ' +
      'draft_text=excluded.draft_text,tailored_text=excluded.tailored_text,framework=excluded.framework,' +
      'origin=excluded.origin,updated_at=excluded.updated_at',
    ).run(
      validated.applicationId,
      validated.round,
      validated.source,
      validated.questionId,
      validated.draftText,
      validated.tailoredText,
      validated.framework,
      validated.origin,
      updatedAt,
    );
    return {
      applicationId: validated.applicationId,
      round: validated.round,
      source: validated.source,
      questionId: validated.questionId,
      draftText: validated.draftText,
      tailoredText: validated.tailoredText,
      framework: validated.framework,
      origin: validated.origin,
      updatedAt,
    };
  });
}

export function getApplicationContextForTailor(db: DatabaseSync, id: string): {
  position: string;
  positionRequirement: string;
  jobDescription: string;
} {
  const validId = applicationIdSchema.parse(id);
  const row = db.prepare('SELECT data FROM applications WHERE id=?').get(validId);
  if (!row || typeof row !== 'object' || !('data' in row) || typeof row.data !== 'string') {
    throw new OperationError('NOT_FOUND', 'That application no longer exists.');
  }
  const parsed = z.object({
    position: z.string(),
    positionRequirement: z.string(),
    jobDescription: z.string(),
  }).parse(JSON.parse(row.data));
  return parsed;
}

export function getQuestionPromptForTailor(db: DatabaseSync, source: QuestionSource, questionId: string): string {
  const ref = questionRefSchema.parse({ source, questionId });
  if (ref.source === 'builtin') {
    const builtin = getBuiltinQuestionsWithCategory().find((item) => item.id === ref.questionId);
    if (!builtin) throw new OperationError('NOT_FOUND', 'That built-in question could not be found.');
    return builtin.prompt;
  }
  const row = db.prepare('SELECT prompt FROM personal_questions WHERE id=?').get(ref.questionId);
  if (!row || typeof row !== 'object' || !('prompt' in row) || typeof row.prompt !== 'string') {
    throw new OperationError('NOT_FOUND', missingPersonalQuestionMessage);
  }
  return row.prompt;
}
