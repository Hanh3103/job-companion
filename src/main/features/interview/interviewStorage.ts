import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { applicationId as applicationIdSchema } from '../../../shared/contracts/application';
import {
  interviewProgressInput,
  interviewRound,
  manualInterviewStatus,
  personalQuestionInput,
  personalQuestionSchema,
  practiceAnswerInput,
  prepNotesInput,
  questionSources,
  validateQuestionRef,
  type InterviewProgress,
  type InterviewRound,
  type ManualInterviewStatus,
  type PersonalQuestion,
  type PersonalQuestionInput,
  type PracticeAnswer,
  type PracticeAnswerInput,
  type PrepNotes,
  type PrepNotesInput,
  type QuestionSource,
} from '../../../shared/contracts/interviewPrep';
import { OperationError } from '../../infrastructure/ipc/operationError';

const notesRowSchema = z.object({
  data: z.string(),
  updated_at: z.string().datetime(),
});

const answerRowSchema = z.object({
  data: z.string(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

const questionRefSchema = z.object({
  source: z.enum(questionSources),
  questionId: z.string().min(1).max(100),
}).strict().refine(validateQuestionRef, {
  message: 'Invalid practice question.',
  path: ['questionId'],
});

function requireApplication(db: DatabaseSync, id: string): void {
  if (!db.prepare('SELECT id FROM applications WHERE id=?').get(id)) {
    throw new OperationError('NOT_FOUND', 'This application no longer exists.');
  }
}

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

export function getInterviewProgress(db: DatabaseSync, id: string): InterviewProgress {
  const validatedId = applicationIdSchema.parse(id);
  requireApplication(db, validatedId);
  const rows = db.prepare(
    'SELECT round,status FROM interview_progress WHERE application_id=? ORDER BY round',
  ).all(validatedId);
  const progress: Record<string, ManualInterviewStatus> = {};
  const rowSchema = z.object({ round: interviewRound, status: manualInterviewStatus });
  for (const row of rows) {
    const parsed = rowSchema.parse(row);
    progress[parsed.round] = parsed.status;
  }
  return interviewProgressInput.parse(progress);
}

export function saveInterviewProgress(
  db: DatabaseSync,
  id: string,
  round: InterviewRound,
  status: ManualInterviewStatus | null,
): InterviewProgress {
  const validatedId = applicationIdSchema.parse(id);
  const validatedRound = interviewRound.parse(round);
  const validatedStatus = manualInterviewStatus.nullable().parse(status);
  requireApplication(db, validatedId);
  const now = new Date().toISOString();
  if (validatedStatus === null) {
    db.prepare('DELETE FROM interview_progress WHERE application_id=? AND round=?')
      .run(validatedId, validatedRound);
  } else {
    db.prepare(
      'INSERT INTO interview_progress(application_id,round,status,updated_at) VALUES(?,?,?,?) ' +
      'ON CONFLICT(application_id,round) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at',
    ).run(validatedId, validatedRound, validatedStatus, now);
  }
  return getInterviewProgress(db, validatedId);
}

export function getInterviewNotes(
  db: DatabaseSync,
  id: string,
  round: InterviewRound,
): PrepNotes | null {
  const validatedId = applicationIdSchema.parse(id);
  const validatedRound = interviewRound.parse(round);
  requireApplication(db, validatedId);
  const row = db.prepare('SELECT data,updated_at FROM interview_prep_notes WHERE application_id=? AND round=?')
    .get(validatedId, validatedRound);
  if (!row) return null;
  try {
    const stored = notesRowSchema.parse(row);
    return { ...prepNotesInput.parse(JSON.parse(stored.data)), updatedAt: stored.updated_at };
  } catch {
    throw new Error('Stored interview preparation notes are invalid');
  }
}

export function saveInterviewNotes(
  db: DatabaseSync,
  id: string,
  round: InterviewRound,
  input: PrepNotesInput,
): PrepNotes {
  const validatedId = applicationIdSchema.parse(id);
  const validatedRound = interviewRound.parse(round);
  const validatedInput = prepNotesInput.parse(input);
  requireApplication(db, validatedId);
  const updatedAt = new Date().toISOString();
  db.prepare(
    'INSERT INTO interview_prep_notes(application_id,round,data,updated_at) VALUES(?,?,?,?) ' +
    'ON CONFLICT(application_id,round) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at',
  ).run(validatedId, validatedRound, JSON.stringify(validatedInput), updatedAt);
  return { ...validatedInput, updatedAt };
}

export function listPersonalQuestions(db: DatabaseSync): PersonalQuestion[] {
  const rows = db.prepare(
    'SELECT id,round,prompt,created_at AS createdAt,updated_at AS updatedAt FROM personal_questions ORDER BY created_at,id',
  ).all();
  try {
    return rows.map((row) => personalQuestionSchema.parse(row));
  } catch {
    throw new Error('Stored personal questions are invalid');
  }
}

export function createPersonalQuestion(db: DatabaseSync, input: PersonalQuestionInput): PersonalQuestion {
  const validated = personalQuestionInput.parse(input);
  const timestamp = new Date().toISOString();
  const record: PersonalQuestion = {
    ...validated,
    id: randomUUID(),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  db.prepare(
    'INSERT INTO personal_questions(id,round,prompt,created_at,updated_at) VALUES(?,?,?,?,?)',
  ).run(record.id, record.round, record.prompt, record.createdAt, record.updatedAt);
  return record;
}

export function updatePersonalQuestion(
  db: DatabaseSync,
  id: string,
  input: PersonalQuestionInput,
): PersonalQuestion {
  const validatedId = z.string().uuid().parse(id);
  const validated = personalQuestionInput.parse(input);
  const existing = getPersonalQuestion(db, validatedId);
  if (!existing) throw new OperationError('NOT_FOUND', 'This personal question no longer exists.');
  if (existing.round === validated.round && existing.prompt === validated.prompt) return existing;
  const updatedAt = new Date().toISOString();
  db.prepare('UPDATE personal_questions SET round=?, prompt=?, updated_at=? WHERE id=?')
    .run(validated.round, validated.prompt, updatedAt, validatedId);
  const updated = getPersonalQuestion(db, validatedId);
  if (!updated) throw new OperationError('NOT_FOUND', 'This personal question no longer exists.');
  return updated;
}

export function removePersonalQuestion(db: DatabaseSync, id: string): null {
  const validatedId = z.string().uuid().parse(id);
  return transaction(db, () => {
    const existing = db.prepare('SELECT id FROM personal_questions WHERE id=?').get(validatedId);
    if (!existing) throw new OperationError('NOT_FOUND', 'This personal question no longer exists.');
    db.prepare("DELETE FROM practice_answers WHERE question_source='personal' AND question_id=?")
      .run(validatedId);
    const result = db.prepare('DELETE FROM personal_questions WHERE id=?').run(validatedId);
    if (Number(result.changes) !== 1) {
      throw new OperationError('NOT_FOUND', 'This personal question no longer exists.');
    }
    return null;
  });
}

function getPersonalQuestion(db: DatabaseSync, id: string): PersonalQuestion | null {
  const row = db.prepare(
    'SELECT id,round,prompt,created_at AS createdAt,updated_at AS updatedAt FROM personal_questions WHERE id=?',
  ).get(id);
  if (!row) return null;
  try {
    return personalQuestionSchema.parse(row);
  } catch {
    throw new Error('Stored personal questions are invalid');
  }
}

export function getPracticeAnswer(
  db: DatabaseSync,
  applicationId: string,
  source: QuestionSource,
  questionId: string,
): PracticeAnswer | null {
  const validatedId = applicationIdSchema.parse(applicationId);
  const ref = questionRefSchema.parse({ source, questionId });
  requireApplication(db, validatedId);
  const row = db.prepare(
    'SELECT data,created_at,updated_at FROM practice_answers WHERE application_id=? AND question_source=? AND question_id=?',
  ).get(validatedId, ref.source, ref.questionId);
  if (!row) return null;
  try {
    const stored = answerRowSchema.parse(row);
    return {
      ...practiceAnswerInput.parse(JSON.parse(stored.data)),
      applicationId: validatedId,
      source: ref.source,
      questionId: ref.questionId,
      updatedAt: stored.updated_at,
    };
  } catch {
    throw new Error('Stored practice answers are invalid');
  }
}

export function savePracticeAnswer(
  db: DatabaseSync,
  applicationId: string,
  source: QuestionSource,
  questionId: string,
  input: PracticeAnswerInput,
): PracticeAnswer {
  const validatedId = applicationIdSchema.parse(applicationId);
  const ref = questionRefSchema.parse({ source, questionId });
  const validatedInput = practiceAnswerInput.parse(input);
  return transaction(db, () => {
    requireApplication(db, validatedId);
    if (ref.source === 'personal' && !getPersonalQuestion(db, ref.questionId)) {
      throw new OperationError('NOT_FOUND', 'This personal question no longer exists.');
    }
    const timestamp = new Date().toISOString();
    db.prepare(
      'INSERT INTO practice_answers(application_id,question_source,question_id,data,created_at,updated_at) VALUES(?,?,?,?,?,?) ' +
      'ON CONFLICT(application_id,question_source,question_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at',
    ).run(validatedId, ref.source, ref.questionId, JSON.stringify(validatedInput), timestamp, timestamp);
    const saved = getPracticeAnswer(db, validatedId, ref.source, ref.questionId);
    if (!saved) throw new Error('Saved practice answer could not be read');
    return saved;
  });
}
