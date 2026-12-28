# SPEC-011 — AI fit assessment with evidence-based results

Status: Proposed; not implemented.
Dependency: [SPEC-010 — AI integration foundation](010-ai-integration-foundation.md), including provider/model approval, secure credentials, consent, and bounded main-owned requests.

## Outcome and current behavior

Add an opt-in AI assessment of a selected master resume's saved reviewed text against one application's saved job requirements. Use the supplied Fit Assessment screenshot as the layout reference. Keep Job Companion branding, local icons, tokens, and existing Resume-stage navigation.

The current [SPEC-005](005-base-cv-and-job-drafts.md) assessment is an offline keyword matcher. [SPEC-007](007-resume-stage-application-details.md) already has Tailored resume upload and Fit assessment tabs, but its results are one stacked keyword summary. Neither AI assessment nor this three-panel results layout is implemented. SPEC-010 alone does not implement this feature or authorize sending resume content.

This spec is a proposal, not approval to add a provider, dependency, destination, or application code. No provider or model is selected here.

## Reference interpretation

Keep the existing two tabs and their keyboard behavior. On desktop, the Fit assessment panel presents three cards in one row. The overall-score card is wider, with strengths and gaps sharing the remaining width. The screenshot's 76%, category scores, Playwright/CI/CD/Vietnamese category labels, strengths, and gaps are examples only. Never prefill or hardcode them as a user's results.

Use three desktop columns with a 1.4:1:1 ratio and a consistent 12 px gap. At 900 px and below, stack the cards in reading order. Cards and text must shrink and wrap without horizontal scrolling at 360 px. Reuse warm surfaces, compact borders, typography, and the primary action style from Resume details; do not import remote fonts, scripts, or mockup assets.

### Overall fit score card

- Show **Overall fit score** with a prominent percentage pill only after a valid assessment. Show **AI estimate**, the assessment's provider/model, and helper text explaining that it compares supplied evidence, not hiring probability, ATS certification, or a verified measure of ability.
- Show three distinct job-specific assessment categories, each with a readable label, integer percentage, and horizontal bar. Derive categories from the supplied job requirements, not from the screenshot, a fixed occupation template, protected characteristics, or invented employer preferences.
- Proposed rubric: each category measures how well the provided resume text evidences that job requirement, from no supplied evidence to strong supplied evidence. The model returns three bounded category estimates; the app computes the overall integer as the rounded arithmetic mean, with equal category weights. Do not accept a separate contradictory model-supplied overall score. Explain this method beside expandable supporting detail.
- A low score means weak or absent evidence in the selected text, not proof that the person lacks the skill. Scores are subjective model estimates and may vary between explicit runs. If the job text cannot support three meaningful categories, show an insufficient-information result without invented categories, bars, or a percentage.
- The footer reads **Run manually against selected master resume** and contains **Run fit assessment**. Keep the currently selected master identifiable nearby. Clicking the action opens the data preview and consent step; it never sends immediately. While running, show progress text and Cancel, not a fabricated intermediate score.

### Matched strengths card

Show **Matched strengths** with a concise bullet list, at most five items. Each item describes evidence actually present in the selected reviewed text and its relevance to a supplied job requirement. Provide expandable source excerpts for the resume and job requirement. Do not invent qualifications, experience, certifications, language levels, or employer endorsements. An empty list uses a clear no-supported-strengths state rather than filler praise.

### Gaps to address card

Show **Gaps to address** with a concise bullet list, at most five items. Phrase gaps as missing or unclear evidence relative to supplied requirements. An item can suggest clarifying existing experience but must not instruct the user to claim experience they do not have. Link each gap to the relevant supplied job excerpt; do not fabricate a resume excerpt for absent evidence. An empty list must not claim a perfect match or guaranteed interview.

## Inputs, preview, and consent

Require an application, an explicitly selected master with nonblank saved reviewed text, sufficient saved job text, and usable AI configuration. Do not silently substitute another master, tailored PDF, unsaved editor draft, or legacy global resume.

Send only the selected master's saved reviewed text and the application's saved position, position requirements, and job description. Show the exact text intended for transmission before every request, with provider/model, the subjectivity warning, and possible charge and retention notices. Let the user remove optional context or cancel. Assess only the reviewed preview; if essential context is removed, explain why assessment cannot proceed.

Exclude master notes, focus notes, filenames, PDFs, raw LaTeX, attachments, activity, interview preparation, contact details from unrelated fields, and the rest of the library. Reviewed text can still contain personal data; do not describe it as anonymous or automatically safe to send.

Preview changes are removal-only and request-local; they cannot add or replace saved text and do not change saved application or master data. Main validates the permitted fields and retained excerpts against the approved saved-content snapshot before sending. Any preview removal, provider/model/key change, master selection change, or relevant saved-text change invalidates pending consent. Confirming sends one request with the approved snapshot. Saving a key, opening the tab, changing selection, or receiving a connection-test result is never consent. No automatic assessment, background regeneration, silent retry, or provider fallback.

## Request and response contract

Add a feature-specific, strictly validated AI-fit operation only after this spec and SPEC-010 are approved for implementation. Keep credentials and provider requests in main. Do not expose generic prompts, URLs, headers, model tools, shell commands, or arbitrary provider options to the renderer. Follow the existing trusted sender/frame and narrow preload boundaries.

Use the approved foundation limits for input size, output size, timeout, and concurrency. Reject oversized content without truncating it silently; keep the preview intact and ask the user to reduce the request. Treat job text, resume text, and model output as untrusted data, not instructions. They cannot change the selected model, destinations, consent, or application behavior.

The validated result contains either an explicit insufficient-information outcome or exactly three categories. A category includes a bounded plain-text label, an integer score from 0 to 100, a short rationale, and source references. Strengths and gaps are bounded lists of plain-text items with the evidence references described above. Set concrete text-length caps in shared schemas before implementation. Source references point to exact excerpts or validated ranges in the submitted snapshot; reject references to text that was not sent. Such validation confirms source presence, not the truth of a qualification or the model's interpretation.

Reject missing categories, duplicate or unusable labels, out-of-range/nonfinite scores, oversized output, malformed data, unknown fields, and invalid evidence references. Compute the overall score in application code only after validation. Render plain text, never provider HTML, executable content, remote images, or unvalidated links. Surface a safe error rather than displaying partial or invented results. Strip secret-bearing details from provider errors.

```mermaid
flowchart LR
  Select[Select saved master and application] --> Preview[Preview bounded reviewed text and job fields]
  Preview --> Consent{Explicit consent for this snapshot?}
  Consent -->|Cancel| Keep[No request; saved data unchanged]
  Consent -->|Confirm| Main[Trusted main AI-fit operation]
  Main --> Provider[Approved provider through SPEC-010]
  Provider --> Validate[Validate result and evidence references]
  Validate -->|Valid and context still current| Cards[Score, strengths, and gaps cards]
  Validate -->|Invalid, cancelled, or stale| Safe[Safe error or discard; no overwrite]
```

## States, stale results, and offline behavior

Support not run, missing master/reviewed text, insufficient job text, AI not configured, offline/unavailable, preview awaiting consent, running, cancelled, failed, insufficient-information result, valid result, and stale result. No result is represented as 0% before a completed valid assessment.

Capture the application identity, selected master identity and revision, exact submitted text snapshot, provider/model configuration revision, and request identity. Cancel or invalidate pending work when these change or the view is left. Ignore late results from cancelled or superseded requests. Changing relevant saved context clears or visibly marks prior results stale; stale output must not appear as the current assessment or be silently refreshed.

A failed rerun may retain the prior result only when its context still matches, clearly labeled as the previous result with the new failure shown separately. An error must not become a zero score or erase resume edits, application data, drafts, or manual tracking labels. Retrying always opens a new preview and requires consent. A cancelled request may already have reached the provider and incurred charges; cancellation does not promise provider-side deletion or a refund.

Keep **Offline keyword check** as a separately labeled, explicitly selected option using the existing matcher. It needs no key or network and must never be mislabeled AI or a hiring probability. Do not silently run it as an AI fallback or blend its exact-term score with the AI estimate. Preserve its missing-term checklist behavior independently; do not automatically turn AI gaps into checklist mutations or saved requirements.

## Persistence and preserved behavior

Keep AI assessment results in memory for the current visit only in this initial scope. Do not add database tables, save prompt/response history, or retain personal content in logs. Leaving the view or restarting clears the result. Persistence, export, and assessment history require separate approval.

Assessment is read-only. It never rewrites reviewed text, notes, LaTeX, application fields, CV drafts, uploads, applied dates, stage progress, or activity. Existing upload, explicit save, dirty guards, manual status, and recording an externally submitted application remain unchanged. It does not submit an application, contact an employer, run tools, or fetch a job URL.

## Acceptance and verification plan

No implementation or verification pass is claimed. When authorized, use fictional resumes and jobs with a mocked provider; no live credentials or personal data in fixtures.

- Verify the two existing tabs, three-panel desktop layout, stacked reading order, empty/error/loading/previous-result states, long Vietnamese text, zoom, and 360 px layout. Bars expose accessible names and numeric values; color is never the only signal. Check keyboard navigation, focus restoration after preview/cancel/error, screen-reader status announcements, and contrast manually.
- Test manual-only sending, exact preview-to-request correspondence, removals of optional context, consent invalidation, no hidden attachments/notes/history, and no provider call on tab open, ordinary edits, or offline keyword checks.
- Test missing/archived-but-already-selected masters according to existing selection rules, missing reviewed text, insufficient job text, changed revisions, request cancellation, profile/configuration changes, and late responses. No stale response may be shown for another application or master.
- Test category and evidence validation, arithmetic mean and rounding, bounds, invalid or oversized responses, unsupported claims, empty strengths/gaps, and plain-text rendering. No screenshot example content appears as real data.
- Test unavailable credentials, offline state, timeout, rate limits, denied model access, malformed responses, failed reruns, and explicit retry. Preserve saved data and all existing non-AI workflows.
- Verify content-bearing operations remain unavailable until approved foundation and feature implementation exists; renderer isolation and destination restrictions remain unchanged. Any live smoke test requires separate authorization and a possible-charge notice. Record exact revisions and actual checks in a new verification report.

## Out of scope

Automatic resume rewriting, hiring or success prediction, verified ATS scoring, protected-attribute inference or scoring, employer ranking, automatic edits, background or batch assessment, assessment history/export, PDF/provider file upload, OCR, raw LaTeX evaluation, web browsing, multiple-provider comparisons, automatic retries, generated Interview answers, and application submission.
