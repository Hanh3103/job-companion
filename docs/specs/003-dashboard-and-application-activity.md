# SPEC-003 — Dashboard and application activity

Status: Defined; not implemented.

## Outcome

Provide a truthful overview of the locally saved job search and a chronological record of each application's progress. Add the minimum structured scheduling and follow-up data needed to make dashboard summaries actionable.

Depends on [SPEC-002](002-application-pipeline-and-detail.md). The existing application rows alone do not contain interview schedules, completed activities, historical stage transitions, or next-step data; do not infer these from a status or updatedAt value.

## Design references

Use the user-provided HireFlow dashboard/pipeline screenshot for the dashboard hierarchy and the application-detail screenshot for the activity timeline and role-details layout. Apply [the shared design system](../../design/DESIGN.md) and [reference adaptation rules](../../design/SPEC-002-003.md).

Screenshots illustrate composition, not verified product data. Salary, resume/ATS scores, goal progress, recruiter identity, and historical deltas are not requirements to fabricate or backfill.

## Proposed scope

### Dashboard and navigation

- Add a working Dashboard destination alongside Pipeline.
- Show the actual total applications and current counts/share by the six supported statuses, derived from saved records.
- Show upcoming scheduled interviews with their real dates/times and associated application. Exclude canceled/completed entries from upcoming items.
- Show saved next steps and follow-ups with due information when available.
- Open the relevant application or filtered pipeline from every actionable summary.
- Distinguish loading, empty, and failure states. Do not show hardcoded demo metrics, fake sparklines, or week-over-week changes without a defined historical source.
- Do not label all tracked roles as active. Any active-only summary must explicitly define the included statuses.

### Application activity

- Add a chronological per-application timeline of persisted events.
- Record future application creation, saved stage changes, and edits through a trusted service operation, not renderer-created audit facts.
- Let users add/edit/delete their own notes and explicit follow-up/next-step entries with suitable confirmation and unsaved-change handling.
- Keep system events distinguishable from user-authored notes. Do not silently rewrite recorded history when a note or application changes.
- Order by event time with a stable tie-breaker. Label dates clearly; do not claim when earlier actions happened without evidence.

### Interviews, next steps, and follow-ups

- Allow a saved application to have scheduled interview entries, with an explicit date/time/timezone and a simple scheduled/completed/canceled lifecycle.
- Let users save a next step and follow-up notes/due information, without inventing recruiter or hiring-manager identities.
- Reflect edits, completion, and cancellation in dashboard summaries and the relevant application's timeline.
- Keep interview scheduling distinct from AI mock-interview practice. No automatic calendar integration, email sending, or OS notifications are implied.

## Data and security requirements

This spec requires an explicitly designed, versioned local migration for activity and scheduling data. Define and review it before implementation; retain existing version-one applications and timestamps, and never reset the database.

Application mutations and their corresponding system events must be committed atomically. If a write fails, neither the application mutation nor its event should report success. Activity, notes, and interview records must have explicit application ownership, validation/size limits, deterministic ordering, and a documented deletion policy.

Do not fabricate an activity history for pre-existing applications. Existing createdAt may support a clearly attributed creation timestamp, but updatedAt cannot reconstruct earlier edits or stage transitions. Define any imported/baseline entry separately from a recorded system event.

Interview calendar dates/times need an explicit timezone policy, including daylight-saving gaps and ambiguous local times. Keep date-only follow-up values distinct from timestamped interviews. Define week boundaries and any historical aggregation before exposing trend metrics.

Keep data local, validate narrow IPC operations in main, retain sandbox/network restrictions, and use parameterized storage operations. Do not add providers, permissions, dependencies, calendar connectors, or external destinations implicitly.

## Decisions to settle before implementation

1. The minimum activity-event schema, edit-event granularity, and retained system-event/deletion policy.
2. Interview timezone handling, rescheduling behavior, and whether multiple interviews per application are required in the first slice.
3. Exact dashboard definitions for active applications, upcoming intervals, and any goals or trends. Start with current counts rather than speculative history.

These decisions do not block SPEC-002 and must not be implemented as guessed database fields during that work.

## Acceptance criteria

1. Dashboard totals and stage breakdowns match saved application records, including empty datasets.
2. Real scheduled interviews appear in the correct time order and open the correct application. Canceled/completed entries do not appear as upcoming.
3. New application mutations create the appropriate system event exactly once, atomically. Failed operations leave no orphan or misleading event.
4. Notes, next steps, and follow-ups remain editable without rewriting system events and persist across restart.
5. Existing installations upgrade without data loss or invented historical records. Migration and failure recovery are covered by tests and manual verification.
6. Dates/timezones, empty/error states, keyboard navigation, long Vietnamese text, and responsive layout are verified.
7. No score, salary, account identity, weekly delta, or progress chart appears without its own real data source and definition.

## Out of scope and retained future requirements

CV intake, AI-provider configuration, fit/ATS scoring, CV tailoring, question generation, answer feedback, compensation analytics, contacts/portal profiles, notifications, calendars, accounts, and sync remain separate work.

For the later mock-interview feature, preserve the user's requirement for two question sources: developer-supplied built-in common questions available by default, and personal questions users can add, edit, and delete. Users can practice questions from either source and retain editable STAR answers. Built-in content must remain separate so app updates do not overwrite personal questions or answers. This requirement is not implemented by SPEC-002 or SPEC-003.

## Verification status

Planning document only. No SPEC-003 code, database migration, dashboard, activity timeline, or interview scheduling is implemented in the SPEC-002 change.
