import type { Application } from '../../../../shared/contracts/application';
import type { ResumeText } from '../../../../shared/contracts/cv';

export interface CvFitAssessment {
  scorePercent: number;
  matchedTerms: string[];
  missingTerms: string[];
  totalTerms: number;
}

const stopWords = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'will', 'you', 'your',
  'have', 'has', 'our', 'not', 'but', 'all', 'can', 'who', 'into', 'more', 'than',
  'such', 'work', 'team', 'role', 'years', 'year', 'experience', 'using', 'able',
  'của', 'và', 'các', 'cho', 'với', 'trong', 'được', 'làm', 'việc', 'kinh', 'nghiệm',
]);

function extractTokens(text: string): string[] {
  const matches = text.toLowerCase().match(/[\p{L}\p{N}]+(?:[+#.-][\p{L}\p{N}]+)*/gu) ?? [];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const token of matches) {
    if (token.length < 2 || stopWords.has(token) || seen.has(token)) continue;
    seen.add(token);
    unique.push(token);
  }
  return unique;
}

export function assessCvFit(resumeText: ResumeText, application: Application): CvFitAssessment {
  const targetText = [
    application.position,
    application.positionRequirement,
    application.jobDescription,
  ].join(' ');
  const targetTokens = extractTokens(targetText);
  const cvTokenSet = new Set(extractTokens(resumeText.content));

  const matchedTerms: string[] = [];
  const missingTerms: string[] = [];
  for (const token of targetTokens) {
    if (cvTokenSet.has(token)) matchedTerms.push(token);
    else missingTerms.push(token);
  }

  const totalTerms = targetTokens.length;
  const scorePercent = totalTerms === 0 ? 0 : Math.round((matchedTerms.length / totalTerms) * 100);
  return {
    scorePercent,
    matchedTerms: matchedTerms.slice(0, 20),
    missingTerms: missingTerms.slice(0, 20),
    totalTerms,
  };
}
