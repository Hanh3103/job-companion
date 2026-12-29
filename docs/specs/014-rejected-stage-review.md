# SPEC-014 — Rejected-stage review and reflection

Status: Proposed; not implemented. Documentation only.

## Outcome and relationship to existing features

Give a Rejected application a dedicated, offline review screen showing where the application ended, actual checkpoint evidence, recorded recruiter/interviewer feedback, the resume submission reference when known, lessons for future roles, and saved job details. Provide explicit correction of rejection metadata and a real **Reopen to Backlog** operation without erasing prior work or pretending to submit a new application.

Rejected means the employer ended the application; Discard remains the user's decision not to continue. Resume/HR/Behavioral/Technical are review checkpoints, not four new pipeline statuses. Keep the six existing pipeline statuses and the separate `interviewStage` field defined by [SPEC-002](002-application-pipeline-and-detail.md). Viewing or correcting rejection metadata does not change interview stages, appointments, preparation statuses, or application status.

This proposes a Rejected-specific route alongside the [Resume screen](007-resume-stage-application-details.md) and [Interview screen](009-interview-application-progress.md). It does not replace those screens or remove existing edit/delete, activity/planning, or per-application CV access. Other statuses retain their existing routes. No AI, provider dependency, network access, scoring algorithm, employer contact, or file submission is introduced.

## Reference and source interpretation

Use the supplied [521-line Rejected-stage HTML](https://uploads.linear.app/84070db9-ffe2-4859-abc6-fb5c7801bda6/443e1df1-a413-4c46-ac80-eedcc8f770c8/90714cf5-e363-49f0-a895-6ff1c96c3dfc) and the [SPEC-014 design contract](../../design/SPEC-014.md) together. The companion document specifies measured layout, typography, spacing, colors, icons, control labels, responsive behavior, and intentional adaptations.

The source is a prototype. It stores three fictional applications in memory, derives Passed/Not reached from array positions, loses unsaved reflection on rerender, and displays a reopen-success banner without actually reopening. None is a production behavior. Do not import CareereLift branding, Tailwind/CDNs, remote fonts/icons, fixture records, fabricated salaries/fit percentages, filename claims, dates, inline handlers, or HTML string injection. Retain Job Companion tokens, local assets, sandboxing, renderer network denial, and existing security boundaries.

## Navigation, header, and selection

Open the dedicated screen from an existing Rejected application's accessible Pipeline title action or double-click, Dashboard/detail navigation, or the application selector. Resolve a requested application by its actual saved UUID. Never substitute the first record after a missing/deleted/inaccessible ID. A record no longer Rejected uses its current stage's route after resolving dirty state; it must not remain under a false red Rejected heading.

The contextual header shows **Pipeline**, actual position, a text-and-icon **Rejected** pill, company, **Rejected on:** with a known event date or **Not recorded**, a truthful offline indicator, and a labeled **Application** selector. Header date is the active rejection episode's supplied date, not `updatedAt`, the current date, an applied date, or an inferred interview date. All text wraps at the 360px minimum window width. Calendar dates remain calendar dates; do not shift them through UTC midnight.

The selector lists actual saved Rejected applications only, labels each as position — company, and uses IDs for identity. Sort by known rejection date descending, unknown dates last, then position/company and UUID for deterministic ties. Distinguish duplicate labels with a short non-sensitive date/context label, not filesystem paths. Selecting an application is navigation only, after dirty/busy guards. Refresh canonical data and clear record-scoped success banners on confirmed context change; no note leakage between records.

With no Rejected applications, show an explicit empty state and **Pipeline**, not the mockup's first fixture. Loading, record-not-found, read failure, and empty collection are separate states. Retry reads without recreating or overwriting data. Native selectors and async results remain bound to the selected application, episode, and revision; ignore results from an older selection.

## Page sections and field provenance

In order, show Application progress, the feedback/reflection section, and Job details. Keep existing Activity/planning and other saved workspace access available below or through established application controls. A rejection view is not permission to delete notes, hide editing capabilities permanently, or recompute personal data.

| Display | Source of truth | Missing/unsupported behavior |
| --- | --- | --- |
| Position/company/status | Current saved application | Do not fabricate fields or show a stale Rejected status |
| Rejected on | Explicit rejection received date on the current episode | Not recorded; recorded-at timestamp is different metadata |
| Rejected at | Explicit optional checkpoint on the episode | Not recorded; never default to Resume |
| Checkpoint outcome/date | Explicit user-recorded employer outcome and optional actual outcome date, with provenance | Outcome not recorded and —; appointment/prep state is insufficient evidence |
| Reason pill | Optional user-entered short reason label | No reason recorded, neutral styling rather than a guessed warning category |
| Recruiter / interviewer note | Optional user-recorded feedback, labeled as recorded by the user | No recruiter/interviewer feedback recorded |
| Resume submitted | Explicit historical submission/file-version reference for this application/episode | Submission file not recorded; current upload/master is not proof of submission |
| Fit summary | Compatible real saved assessment with method, time, and exact source-version provenance, only if separately supported | No saved assessment; no score computed or persisted by this feature |
| Reflection | Explicitly saved text keyed to application + rejection episode | Empty editor and Not saved yet, not an example lesson |
| Job details | Rejection-time saved-context snapshot when present; otherwise clearly labeled current saved application fields | Not specified / unavailable as appropriate; never claim an original-posting snapshot exists |

The prototype's Domain experience placeholder becomes Domain mismatch when its script runs; neither is a default taxonomy. Its 64%, 81%, and 79% values are fictional. The current local keyword assessment is transient under SPEC-007; SPEC-011 proposes AI estimates but does not introduce assessment history. Therefore the current baseline has no compatible historical fit record to populate this chip. Display **No saved assessment** until a separately approved, real persisted source exists. Do not run keyword or AI assessment on entering Rejected, relabel overlap as ability/hiring probability, or create score history merely to fill the mockup.

Similarly, an applied date plus the current tailored upload does not establish which file was actually submitted. A compatible explicit historical reference may show its recorded display name/version with **User-recorded submission** provenance. If later removed, retain permitted textual provenance with **File no longer available**, not an active file capability. This screen adds no Open/Download file or URL action and must not expose raw paths.

## Rejection episode and history model

Represent each transition into Rejected as a separate application-owned rejection episode. Its app-generated identity, creation timestamp, actual status-transition reference when available, revision, optional received date/checkpoint/reason/feedback, checkpoint facts, reflection, and job-context snapshot are separate from the application status field. Dates and text supplied by the user are recorded claims, not independently verified employer data.

A future confirmed transition into Rejected creates a new episode in the same transaction as the status update and existing status-history event. Re-saving Rejected while already Rejected does not create another episode. Support every status-changing entry point, including Pipeline move, edit form, and any existing stage action, with the same domain operation. Missing optional details produce an honest unknown episode, not a mandatory invented rejection reason or checkpoint.

On first entry to Rejected, snapshot the then-saved permitted job fields as **Saved job details at rejection**, with actual captured-at time and field provenance. This is a snapshot of what the app knew, not proof of the original job posting. Capture no new resume content, attachment bytes, provider output, or private prep notes. Later edits to application/job text do not silently rewrite that snapshot. The screen may identify that current saved job details differ; it never substitutes them under a historical label.

For legacy applications currently Rejected before this feature, the additive migration creates exactly one active compatibility episode per application, in the migration transaction, with a persisted main-generated UUID and origin legacy. Leave received date, checkpoint, reason, feedback, reflection, checkpoint facts, and rejection-time snapshot absent/unknown. Its migration-time created timestamp means recorded in app, not rejected by the employer. Rerunning/recovering migration cannot create duplicates; older historical status events are preserved without fabricating episodes or employer communications. Do not infer rejection date from updatedAt or a generic status event. At most show **Marked Rejected in app at ...** separately when that actual history exists. The legacy job fallback is **Current saved job details — no rejection-time snapshot**.

An active Rejected application shows the current episode. Every confirmed transition out of Rejected, through any existing stage-writing route and to any non-Rejected status, closes that episode as historical in the same transaction as the status/history update. Backlog reopening is the specifically confirmed action defined below, not the only exit requiring closure. Another genuine transition into Rejected starts a new episode without carrying forward feedback or lessons as if they belonged to the new outcome. Preserve prior feedback/reflection/snapshots and all existing records. A full multi-episode history browser, restoring an old episode as current, and a new application-attempt workflow are outside this screen's scope. Retention and identity still must make future history access possible.

## Application progress and truthful checkpoint states

Present four checkpoints in this fixed visual order. The numbering matches the supplied reference and does not assert that every employer uses this order or that every round occurred.

| Stored checkpoint | Tile title | Supporting description | Rejection selector label |
| --- | --- | --- | --- |
| resume | Resume | CV review & fit check | Resume screening |
| hr | 1. HR | Recruiter screen | 1. HR interview |
| behavioral | 2. Behavioral | Team & culture fit | 2. Behavioral interview |
| technical | 3. Technical | Architecture & coding | 3. Technical interview |

Use the full selector label in **Rejected at: ...** for consistent header/badge wording, rather than the prototype switching Resume screening to Resume after rendering. Add **Not recorded** to the selector for legacy/unknown cases. Selector values are checkpoint identifiers or an explicit empty/unknown value, never pipeline stage strings or interview outcome mutations.

State semantics supersede the prototype's index arithmetic:

- **Rejected here** is the explicitly selected rejection checkpoint for this episode. Its date is that checkpoint's recorded outcome date when known, not automatically the date feedback was received or the appointment occurred.
- **Passed** requires an explicit user-recorded employer pass outcome. It is not inferred from an earlier position, `interviewStage`, a completed appointment, a manual Done/Passed preparation label, a fit-assessment result, an uploaded resume, or an applied date.
- **Not reached** requires an explicit record that the checkpoint was not reached. Absence of an appointment or a later position alone is not proof.
- **Skipped** represents an explicitly recorded skipped/not-required checkpoint. Do not call it Passed or Not reached.
- **Outcome not recorded** is the default for all other checkpoints. Missing data remains unknown, not red/green success/failure.

Show a date only for an actual recorded checkpoint outcome, with provenance in accessible supporting detail. Blank dates show an em dash with an accessible **Date not recorded** description. Do not synthesize dates, copy the rejection date to every tile, use dates from a different episode, or infer interview rounds by title. Known non-linear results can remain visible; show a factual inconsistency warning when records conflict instead of rewriting them into a linear story.

The timeline is a read-only summary. Its cards do not act as navigation or imply a live current interview round. Existing Interview preparation status controls retain their separate meaning and values.

### Correcting the rejection checkpoint

**Rejected at stage** changes the recorded checkpoint, not the application pipeline status. For a change from the confirmed saved value, show a compact confirmation naming the previous and next checkpoint and explicitly stating that other checkpoint outcomes, dates, feedback, and reflection will not be inferred or overwritten. Do not save simply by tabbing through options. Choosing the same saved value is a no-op.

After confirmation, use a revision-checked narrow mutation. Keep the proposed selection visibly pending until persistence confirms; only then update the badge/timeline. A failed save retains the saved timeline and pending choice with Retry/Reload saved controls and a dirty guard. Retry after an uncertain result reconciles the original mutation ID rather than duplicating it.

If the proposed checkpoint has conflicting explicit Passed/Skipped/Not reached evidence, do not hide that evidence under a new Rejected here badge. Route to Edit rejection details for an explicit correction and confirmation; preserve prior saved facts until the transaction succeeds. Moving the rejection marker away from a previous target leaves that old checkpoint unknown unless it has its own explicit fact. Never automatically label earlier tiles Passed or later tiles Not reached. This operation never updates `interviewStage`, appointment status, manual preparation progress, or resume tracking.

## Rejection details entry and editing

The HTML has no way to enter the displayed date, feedback, reason, or outcome evidence. As an explicit product adaptation, add a compact **Edit rejection details** action alongside the progress controls. It opens a dialog using existing app primitives, not a new full-page editor or provider workflow. The design contract details its added controls and makes clear they are not present in the source HTML.

Fields are **Rejected on** (optional calendar date), **Rejected at stage** (the same options including Not recorded), **Reason label** (optional plain text), and **Recruiter / interviewer note** (optional multiline text). Identify feedback as user-recorded, not authenticated recruiter content. An optional **Checkpoint facts** section lists the four checkpoint names with explicitly recorded outcome and optional outcome date. Outcomes are Outcome not recorded, Passed, Not reached, and Skipped; the current rejection target displays Rejected here and its date instead. Never preselect Passed for earlier rows or Not reached for later rows.

A checkpoint changing into/out of the rejection target requires explicit review of affected facts. Replacing conflicting recorded evidence is named in the confirmation and committed atomically with the episode edit; no silent deletion of facts or reinterpretation of other rounds. Preserve prior values in the domain's correction/audit mechanism where required, without inventing an employer event. The dialog saves episode metadata only, not unsaved reflection text or unrelated application inputs.

Use main-authoritative validation and shared character-count semantics. Proposed bounds filling gaps in the HTML are reason label 120 characters, feedback 10,000 characters, reflection 10,000 characters; existing position/company/job field limits remain unchanged. Trim label edges, preserve meaningful feedback/reflection whitespace, newlines, Unicode, and Vietnamese diacritics. Calendar dates must be real YYYY-MM-DD dates; absence is valid. Treat a date conflict as a visible correction warning, never automatically fix or shift dates. Received date, actual outcome date, appointment date, applied date, and app-recorded timestamps are distinct fields.

Metadata creation/corrections use explicit Save rejection details, optimistic episode revision, and an operation ID. Main rechecks application ownership/current status/active episode. A definite failure retains all dialog fields. An uncertain result provides committed-version reconciliation without discarding the draft first. Cancel, Escape, backdrop close if supported, application switching, Pipeline navigation, and app close honor dialog dirty/busy guards. Do not label the metadata saved when only a local select changed.

## Rejection Feedback and reflection

The left column is read-only recorded context: **Rejection Feedback**, optional reason pill, **Recruiter / interviewer note**, and a **Resume submitted** summary with any truthful assessment provenance. Render feedback as inert text with preserved line breaks. Empty feedback has an explicit helper; never generate a reason or lesson from the stage or protected/personal characteristics.

The right column is **Lessons Learned & Next Time**, supporting text **Saved locally for future roles**, label **What to adjust before applying again**, a six-row plain-text reflection editor, and **Save reflection**. The supporting text describes the storage destination, not whether current edits have saved. Show **Not saved yet**, **Unsaved changes**, **Saving...**, actual saved time, failed save, and stale revision states nearby.

Save reflection persists only the current application + current rejection episode's reviewed reflection. It does not update feedback/reason/checkpoint, current application `updatedAt`, pipeline status, preparation notes, question answers, fit results, job details, or resume files. It is separate from Activity notes and SPEC-013 playbooks. Clearing previously nonblank saved text requires confirmation. Preserve line breaks and empty values exactly; do not substitute a fixture lesson when blank.

After confirmed persistence, refresh the canonical reflection revision/time and show record-scoped **Saved reflection locally.** On failure retain both the saved value and unsaved editor; do not announce success. On stale or uncertain outcomes allow reading the committed revision, preview differences, and require an explicit choice before replacing editor text. Never blindly resubmit stale content or automatically merge another writer's note. A failed/stale response for an old application/episode cannot populate the newly selected editor.

Guard unsaved reflection before switching applications, leaving the screen, reopening, editing rejection metadata in a way that would replace its context, deleting the application, or closing the window. A metadata-only change that leaves the selected episode intact must not rerender away the reflection draft. If dialog and reflection are both dirty, saving one resolves only that scope; recheck the other before continuing navigation. Cancel preserves remaining drafts, and previously confirmed saves stay saved.

## Reopen to Backlog

**Reopen to Backlog** is a real state-changing operation, not a banner or a new employer submission. Resolve reflection/dialog drafts first. Confirm the actual position/company, current Rejected status, destination Backlog, preservation of feedback/reflection and application records, and that no resume is submitted or appointment scheduled.

Main validates current application status, active episode identity and revisions, then atomically moves the existing application to Backlog, closes the current rejection episode as historical with an actual reopen timestamp, and writes the normal app-owned status-history event exactly once. Preserve application ID, created/applied dates, job data, resume links/files/drafts, interview stage, appointment records, preparation progress/notes/answers, activity, and rejection history. Do not reset them to pretend a fresh recruitment process has occurred. Recording a later real application or resetting preparation remains an explicit separate action.

Disable conflicting controls while pending. On confirmed success use the returned canonical record and navigate to Pipeline with Backlog selected. Preserve other existing Pipeline filters; if they hide the reopened record, announce that fact and provide the existing filter-clear path rather than claiming it is visible. Focus the reopened card's title when visible, otherwise the Pipeline heading. The Rejected selector/counts must no longer include that record. Show **Moved to Backlog. Prior rejection retained; no new application submitted.**

With a confirmed no-write failure, the reopen operation leaves the saved application/episode unchanged and retains any still-unresolved editor state. Prior confirmed saves stay saved; drafts explicitly discarded before confirmation are not resurrected after cancellation or failure. On an uncertain outcome reconcile by operation ID/canonical state before retry or navigation; do not create duplicate status events or claim the application stayed Rejected without confirmation. If another actor changed/deleted the record, show the real conflict instead of reopening stale data. Canceling confirmation adds no mutation. Every other existing route out of Rejected follows the same episode/history-preservation rule, whether its destination is Backlog or another valid status.

```mermaid
flowchart LR
  A[Load saved Rejected application] --> B[Review recorded evidence]
  B --> C[Edit reflection]
  C --> D[Save reflection only]
  B --> E[Review rejection metadata changes]
  E --> F[Save episode metadata only]
  B --> G[Resolve dirty drafts and confirm reopen]
  G -->|Cancel| B
  G -->|Confirm| H[Atomic Backlog status and episode closure]
  H -->|Confirmed| I[Pipeline with retained rejection history]
  H -->|Confirmed no-write failure| J[Show failure and retain unresolved editor state]
  H -->|Uncertain result| K[Reconcile canonical state before retry or navigation]
```

## Job details

Retain the source's Job details card order: title/subtitle and location/optional metadata pills, then role summary/key requirements on the left and Posting metadata on the right. Prefer the current rejection episode's saved-context snapshot; otherwise visibly label current saved values as nonhistorical. Do not claim to compare the original posting when only today's edited description is available.

Use saved `jobDescription` as the role-summary content unless a separately approved summary field exists; do not summarize with AI or truncate away material silently. Use `positionRequirement` as requirements text, preserving lines. The prototype's list is appropriate only for actual separately structured items; do not split arbitrary prose into invented requirements or copy fixture bullets. No remote job fetch, live link, recruiter lookup, scraping, or automatic correction.

Location/work mode, employment type, submission route, application URL, company type, required languages, applied date, and saved date follow existing canonical fields. Keep application URLs inert. A generic third-party submission route is not evidence of a specific website such as ITviec, VietnamWorks, or LinkedIn. Salary and experience-level fields do not exist in the baseline contract: omit the salary chip and show Experience level as **Not recorded** or omit that metadata row accessibly. Do not infer compensation/experience from role title or parsed prose, or introduce editable salary/experience fields through this spec.

Blank supported optional fields read **Not specified**. Historical snapshots lacking a field say **Not captured in rejection snapshot**, not a current replacement disguised as historical data. Label dates by their actual meaning. Long descriptions, requirements, filenames, and Vietnamese text wrap without horizontal scrolling. Saved filenames and sources are plain text, not file or browser capabilities.

## Architecture, persistence, and safety

Use feature-oriented views/presenters/typed clients, strict shared schemas, trusted main-window/main-frame checks, narrow handlers, domain services, and parameterized storage. Validate application/episode IDs, profile ownership, enum values, text/date bounds, unknown fields, revisions, and operation identities in main. Do not expose a generic SQL/filesystem/shell/URL or provider bridge. Render all user/record content as text, never source `innerHTML`.

Define an additive migration and rollback plan before implementation using the next available schema version then; none is reserved here. Introduce application-owned rejection episodes/facts/reflections with proper foreign keys and atomic mutations. Coordinate all existing status-writing routes through the domain operation. Preserve historical event text, existing IDs and dates, application fields, interview records/prep, question/answer records, resume data, and activity. Application deletion cascades its new rejection-owned records only under the existing explicit application-deletion confirmation; reopening is never deletion.

Status changes and correction metadata must remain truthful app-owned records, not employer communications. Reflection saves do not emit a pipeline transition. Resolve concurrent or uncertain writes without data loss or duplicate side effects. Do not store full personal field values in error messages, diagnostics, or logs. Local notes and job metadata are not encrypted merely because another feature protects API keys.

Use the existing isolated Demo profile/reset rules, with fictional fixtures only. Demo never reads normal-profile rejected applications or credentials. No new dependency, network destination, permission, remote asset, scheduler, notification, AI score, or external action is required or authorized.

## Acceptance and verification plan

This document does not implement the screen or claim tests, builds, migrations, runtime, accessibility, screenshot parity, or live data verification. When implementation is authorized, use fictional fixtures and fault injection without live employer/provider contact.

1. Test Rejected routing from Pipeline/Dashboard, actual rejected-only selector, duplicate labels, deterministic ordering, dirty switching, empty/not-found/load-error states, stale async loads, and records leaving Rejected externally.
2. Verify unknown legacy metadata never defaults to Resume or a fabricated date; six main stages and interview-stage semantics remain unchanged. Test new/repeated rejection episodes, no duplicate episode for same-stage save, historic closure, and additive migration/rollback.
3. Verify each of the four selected rejection checkpoints, unknown checkpoint, actual user-recorded Passed/Not reached/Skipped facts, missing dates, non-linear/conflicting evidence, and no inference from preparation status, appointments, file existence, fit labels, or array position.
4. Verify checkpoint-change confirmation, same-value no-op, explicit conflicting-fact correction, actual pending/saved/failed states, retained reflection drafts across metadata saves, and narrow mutation scope.
5. Verify metadata entry bounds, date validation and semantic distinctions, Unicode, empty feedback/reason, explicit saved provenance, failure/uncertain-result reconciliation, profile ownership, and forged IDs/fields rejected in main.
6. Verify independent reflection saves/clear confirmation, actual saved time, restart persistence, revision conflicts, failed saves and stale-result retention, multiple dirty scopes, keyboard close/navigation guards, and no cross-write to Activity/prep/playbooks.
7. Verify confirmed reopen atomically updates status/episode/history once, preserves all existing personal records, refreshes counts/routes/selector, respects filtered visibility/focus, and does not submit, schedule, erase dates, or reset preparation. Test canceled, failed, concurrent, and uncertain outcomes.
8. Verify submission provenance versus current upload, removed-file labels, absent historical fit scores, no automatic scoring/AI calls, historical/current job detail labels, missing salary/experience, inert URLs, and no fabricated source/site facts.
9. Verify all [design acceptance states](../../design/SPEC-014.md#design-acceptance-checklist), long Vietnamese and multiline text, 360px windows, zoom, keyboard/focus/dialog behavior, accessible status announcements, offline operation, Demo isolation/reset, and unchanged Resume/Interview/Pipeline workflows.

## Out of scope

New pipeline statuses, a new submitted application/attempt, automatic reapplication or employer contact, email/portal import, new attachments or file opening, feedback generation, HR/legal conclusions, AI or keyword scoring, saved-assessment history creation, resume comparison, compensation/experience fields, inference of employer pass/fail, automatic appointment/prep changes, notifications, multi-episode history browsing, deleting past rejections on reopen, cloud sync, remote assets, and packaging restoration.
