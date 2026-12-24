import type { Interview } from '../../../../shared/contracts/activity';
import {
  builtinInterviewQuestions,
  interviewRounds,
  practiceQuestionKey,
  type AutoInterviewStatus,
  type InterviewRound,
  type PersonalQuestion,
  type QuestionSource,
} from '../../../../shared/contracts/interviewPrep';

export type InterviewStatusTone = 'positive' | 'negative' | 'caution' | 'info' | 'neutral';

export interface InterviewQuestionOption {
  key: string;
  source: QuestionSource;
  id: string;
  round: InterviewRound;
  prompt: string;
}

export const interviewRoundNumbers: Record<InterviewRound, number> = {
  HR: 1,
  Behavioral: 2,
  Technical: 3,
};

export function interviewStatusTone(status: string): InterviewStatusTone {
  if (status === 'Passed') return 'positive';
  if (status === 'Failed') return 'negative';
  if (status === 'Coming up') return 'caution';
  if (status === 'Preparing') return 'info';
  return 'neutral';
}

/** Auto labels derive from saved interview records linked to a round, never from titles. */
export function deriveAutoInterviewStatus(
  round: InterviewRound,
  interviews: readonly Interview[],
  now: number,
): AutoInterviewStatus {
  const linked = interviews.filter((interview) => interview.round === round);
  const scheduled = linked.filter((interview) => interview.status === 'scheduled');
  const startsAt = (interview: Interview): number => Date.parse(interview.startsAt);

  if (scheduled.some((interview) => startsAt(interview) >= now)) return 'Coming up';
  if (linked.some((interview) => interview.status === 'completed')) return 'Completed';
  if (scheduled.some((interview) => startsAt(interview) < now)) return 'Scheduled time passed';
  if (linked.some((interview) => interview.status === 'canceled')) return 'Canceled';
  return 'Not scheduled';
}

export function sortPersonalQuestions(questions: readonly PersonalQuestion[]): PersonalQuestion[] {
  return [...questions].sort((first, second) =>
    first.createdAt.localeCompare(second.createdAt) || first.id.localeCompare(second.id));
}

/** Deterministic order for a round: built-ins in source order, then personal questions by creation. */
export function buildQuestionOptions(
  round: InterviewRound,
  personalQuestions: readonly PersonalQuestion[],
): InterviewQuestionOption[] {
  const builtins: InterviewQuestionOption[] = builtinInterviewQuestions
    .filter((question) => question.round === round)
    .map((question) => ({
      key: practiceQuestionKey('builtin', question.id),
      source: 'builtin',
      id: question.id,
      round: question.round,
      prompt: question.prompt,
    }));
  const personal: InterviewQuestionOption[] = sortPersonalQuestions(
    personalQuestions.filter((question) => question.round === round),
  ).map((question) => ({
    key: practiceQuestionKey('personal', question.id),
    source: 'personal',
    id: question.id,
    round: question.round,
    prompt: question.prompt,
  }));
  return [...builtins, ...personal];
}

export function findQuestionOption(
  questions: readonly InterviewQuestionOption[],
  key: string | undefined,
): InterviewQuestionOption | null {
  if (!key) return null;
  return questions.find((question) => question.key === key) ?? null;
}

export function nextQuestionKey(
  questions: readonly InterviewQuestionOption[],
  currentKey: string | undefined,
): string | null {
  if (questions.length === 0) return null;
  const index = questions.findIndex((question) => question.key === currentKey);
  return questions[(index + 1) % questions.length]?.key ?? null;
}

export function isSameAnswer(
  first: { situation: string; task: string; action: string; result: string },
  second: { situation: string; task: string; action: string; result: string },
): boolean {
  return first.situation === second.situation
    && first.task === second.task
    && first.action === second.action
    && first.result === second.result;
}

export function isSameNotes(
  first: { questionsToAsk: string; talkingPoints: string },
  second: { questionsToAsk: string; talkingPoints: string },
): boolean {
  return first.questionsToAsk === second.questionsToAsk
    && first.talkingPoints === second.talkingPoints;
}

export function isSameProgress(
  first: Partial<Record<InterviewRound, string>>,
  second: Partial<Record<InterviewRound, string>>,
): boolean {
  return interviewRounds.every((round) => (first[round] ?? null) === (second[round] ?? null));
}
