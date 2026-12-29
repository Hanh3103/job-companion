import type { QuestionSource } from '../../../../shared/contracts/interviewPrep';
import type { QuestionCategory, QuestionSummary } from '../../../../shared/contracts/questionBank';

export type QuestionSourceFilter = 'all' | QuestionSource;
export type QuestionCategoryFilter = 'All' | QuestionCategory;

export function questionKey(source: QuestionSource, id: string): string {
  return `${source}:${id}`;
}

export function countQuestionsBySource(questions: readonly QuestionSummary[]): {
  all: number;
  builtin: number;
  personal: number;
} {
  let builtin = 0;
  let personal = 0;
  for (const question of questions) {
    if (question.source === 'builtin') builtin += 1;
    else personal += 1;
  }
  return { all: questions.length, builtin, personal };
}

export function filterQuestionBank(
  questions: readonly QuestionSummary[],
  sourceFilter: QuestionSourceFilter,
  categoryFilter: QuestionCategoryFilter,
  searchQuery: string,
): QuestionSummary[] {
  const normalized = searchQuery.trim().toLowerCase();
  return questions.filter((question) => {
    if (sourceFilter !== 'all' && question.source !== sourceFilter) return false;
    if (categoryFilter !== 'All' && question.category !== categoryFilter) return false;
    if (!normalized) return true;
    const inPrompt = question.prompt.toLowerCase().includes(normalized);
    const inMaster = (question.masterAnswer?.content ?? '').toLowerCase().includes(normalized);
    return inPrompt || inMaster;
  });
}
