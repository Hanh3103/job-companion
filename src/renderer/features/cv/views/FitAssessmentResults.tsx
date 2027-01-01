import type { JSX } from 'react';
import type { FitAssessmentResponse } from '../../../../shared/contracts/resumeAi';

interface FitAssessmentResultsProps {
  assessment: FitAssessmentResponse;
}

export function FitAssessmentResults({ assessment }: FitAssessmentResultsProps): JSX.Element {
  const assessed = assessment.status === 'assessed';
  return (
    <div className="resume-fit-cards">
      <section className="resume-fit-card resume-fit-score-card" aria-label="Overall fit score">
        <header className="resume-section-heading">
          <h3>Overall fit score</h3>
          {assessed && <span className="badge">{assessment.overallScore}%</span>}
        </header>
        {!assessed ? (
          <div className="resume-fit-insufficient">
            <p><strong>Insufficient job information</strong></p>
            <p>{assessment.reason}</p>
          </div>
        ) : (
          <>
            <p>
              <strong>AI estimate</strong> — {assessment.providerLabel} / {assessment.model}
            </p>
            <p>
              Compares the supplied resume and job evidence. Scores are subjective model estimates,
              not a hiring probability, ATS certification, or verified measure of ability.
            </p>
            <ul className="resume-fit-categories">
              {assessment.categories.map((category) => (
                <li key={category.label}>
                  <div className="resume-fit-category-heading">
                    <span>{category.label}</span>
                    <span>{category.score}%</span>
                  </div>
                  <progress
                    max={100}
                    value={category.score}
                    aria-label={`${category.label}: ${category.score}%`}
                  >
                    {category.score}%
                  </progress>
                  <p>{category.rationale}</p>
                </li>
              ))}
            </ul>
            <details className="resume-fit-method">
              <summary>How the overall score is calculated</summary>
              <p>
                The overall estimate is the rounded arithmetic mean of the three category scores,
                weighted equally. Low scores mean weak or absent evidence in the supplied text, not
                proof that the person lacks a skill.
              </p>
            </details>
          </>
        )}
      </section>

      <section className="resume-fit-card" aria-label="Matched strengths">
        <header className="resume-section-heading">
          <h3>Matched strengths</h3>
        </header>
        {!assessed ? (
          <p>No strengths are shown for an insufficient-information result.</p>
        ) : assessment.strengths.length === 0 ? (
          <p>No supported strengths were identified in the supplied text.</p>
        ) : (
          <ul className="resume-fit-findings">
            {assessment.strengths.map((strength, index) => (
              <li key={`${strength.summary}-${index}`}>
                <p>{strength.summary}</p>
                <details>
                  <summary>Supporting excerpts</summary>
                  <p><strong>Resume:</strong> {strength.resumeExcerpt}</p>
                  <p><strong>Job:</strong> {strength.jobExcerpt}</p>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="resume-fit-card" aria-label="Gaps to address">
        <header className="resume-section-heading">
          <h3>Gaps to address</h3>
        </header>
        {!assessed ? (
          <p>No gaps are shown for an insufficient-information result.</p>
        ) : assessment.gaps.length === 0 ? (
          <p>No missing or unclear evidence was identified in the supplied text.</p>
        ) : (
          <ul className="resume-fit-findings">
            {assessment.gaps.map((gap, index) => (
              <li key={`${gap.summary}-${index}`}>
                <p>{gap.summary}</p>
                <details>
                  <summary>Job requirement excerpt</summary>
                  <p>{gap.jobExcerpt}</p>
                </details>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
