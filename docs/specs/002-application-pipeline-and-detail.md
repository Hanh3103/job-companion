# SPEC-002 — Application pipeline and detail

Status: Implemented in source; local verification pending.

## Outcome

Organize the existing locally saved applications into a status-column pipeline and open a dedicated application-detail screen. The same saved records must remain usable in a list view and through the existing create, edit, and delete workflows.

## Design references

Use the user-provided HireFlow dashboard/pipeline screenshot and application-detail screenshot as layout and interaction references. The pipeline and role-details portions inform this spec. The dashboard and activity timeline belong to [SPEC-003](003-dashboard-and-application-activity.md).

Apply [the shared design system](../../design/DESIGN.md), not the screenshots' branding or green palette. The detailed adaptation rules are in [the reference contract](../../design/SPEC-002-003.md). Example companies, dates, salaries, scores, people, and counts in the references are mock data and must not become application data.

## Scope

### Navigation and pipeline

- Add a compact application sidebar with a working Pipeline destination. Do not display a Dashboard destination until SPEC-003 is implemented.
- Open the pipeline in Board view by default. Offer a List view over the same records.
- Show six statuses in contract order: Backlog, Resume, Interview, Offer, Rejected, and Discard. Rejected is the company's decision; Discard is the user's decision not to continue.
- Each board column has its actual record count and an explicit empty state. The All filter shows all six columns, including empty columns. A specific status filter shows only its matching column and records.
- Reuse the existing status filter. The default order is deadline ascending, no-deadline records last, and UUID ordering for equal deadlines. The list uses the selected sort across its visible records; each board column uses it within that column. [SPEC-004](004-pipeline-search-filter-and-sort.md) defines the additional sort orders.
- Compact cards show position first, company second, and the saved deadline or No deadline. The column gives the main stage. Interview cards show HR, Behavioral, and Technical badges, with only the explicitly saved current interview stage highlighted. Do not copy example fit scores or invent assessment results.
- Opening a card shows the record's detail screen. Keep the selected board/list view and filter when returning during the same app session. On restart, default to Board and All; saved application data persists.
- Keep loading, initial empty, filtered empty, and storage failure states distinguishable. Provide a working load retry.

### Changing status

- Desktop users can drag a card into another column. Preserve a labeled native stage selector inside each card's Move menu for keyboard and touch use. The title button opens details; double-clicking noninteractive card content also opens details. Ignore external or canceled drags and same-stage drops.
- Save through the existing typed update operation and validated main-process boundary. Do not include record metadata in the strict input payload.
- Keep the card in its saved column until persistence succeeds. Then use the returned canonical record, update counts, and apply the active filter. A card moved out of a filtered status may disappear from that view.
- On failure, retain the saved record and stage, show a clear error, and allow selecting the intended status again to retry.
- Prevent overlapping writes and duplicate submissions. Disable conflicting navigation and mutation controls while saving, deleting, or changing status. Selecting the already saved status is a no-op.

### Application detail and editing

- Provide a read-only role-detail screen for every existing application input field. Use Not specified for empty optional values. Preserve Unicode, multiline text, and raw calendar dates without timezone conversion.
- Provide working Edit, Delete, and Back to pipeline actions. Application links remain inert text; this spec does not add external navigation.
- Reuse the existing controlled form and strict validation. New applications and successful edits open the saved detail screen.
- Canceling an edit returns to the saved detail screen; canceling creation returns to the pipeline. Neither writes changes.
- Preserve unsaved-change confirmation when canceling or navigating away from a dirty form. Keep the native close guard for unsaved changes and in-flight writes.
- Keep entered form values after validation, IPC, or storage failure. Report success only after persistence succeeds.
- Keep delete confirmation and safe retry/cancel behavior. Successful deletion returns to the pipeline.

### Accessibility and responsive behavior

- Use real buttons, labeled selects, visible focus, textual status labels, and accessible dialogs. Do not nest a select inside a card button.
- Put focus on the new screen heading after navigation. After a stage operation, focus its visible selector or title button; use the heading if the filter removes the card. Never focus a control inside a closed Move menu.
- Use six equal-width columns across a wide content area with no horizontal board scrolling. At content widths of 1080px, 680px, and 420px or below, wrap to three, two, and one columns respectively. Keep stage order and allow vertical scrolling rather than squeezing text or hiding stages. The desktop window minimum width is 360px. Offer List as an alternative.
- Use a compact top navigation arrangement at narrow widths. Long Vietnamese text and long URLs must wrap without forcing the whole window wider.
- Use existing local fonts/fallbacks and tokens. No new remote assets, font requests, motion requirement, or dependencies.

## Architecture and storage

Follow [the feature-based MVP architecture](../feature-architecture.md). Keep JSX in views, screen/form state and async transitions in the presenter, pure filtering/grouping in the feature model, and bridge access in the typed client. The status action reuses the existing application update contract.

```mermaid
stateDiagram-v2
  Pipeline --> Details: Open saved application
  Pipeline --> Form: Add application
  Details --> Form: Edit
  Form --> Details: Saved or canceled existing edit
  Form --> Pipeline: Canceled new application
  Details --> Pipeline: Back or confirmed deletion
```

The original SPEC-002 reused the application update contract. The pipeline redesign introduced the version-four migration to map legacy names atomically. See [database migrations](../database-migrations.md) for the migration history and current version. The redesign preserved record IDs, application dates, timestamps, interview and entry data, resume drafts, and existing event text. It did not invent migration events. User-driven stage and current interview-stage edits retain SPEC-003’s atomic history behavior. The redesign added no IPC channel, dependency, permission, or network access.

## Out of scope

Dashboard charts and aggregates, historical trends, activity logs, interviews and reminders, next-step/follow-up fields, compensation and recruiter data, search, custom stages, manual card ordering, accounts, sync, CV processing, ATS/resume scores, AI tailoring, and interview preparation. Do not render nonfunctional buttons or invented metrics for these features.

## Acceptance and verification

1. Existing version-one records appear exactly once in the appropriate board column and in the list, with correct counts and ordering.
2. Every existing status is available. Filtering and switching Board/List preserve the same saved data and filter.
3. Changing a status persists once, moves the card only on success, updates counts, and survives restart. Other fields and creation time are preserved.
4. A failed stage update keeps the original card/stage and permits retry. A second write cannot start while one is pending.
5. Open, edit, save, cancel, delete, and return navigation work from both views. Dirty edits prompt before discard and survive failure.
6. All application fields remain readable/editable, including Unicode and optional blanks. No HTML, pasted instructions, or URLs execute.
7. Keyboard-only operation can navigate the pipeline, change stage, use dialogs, and return from details. Focus remains useful when a filtered card disappears.
8. Narrow and wide windows remain usable, including the six-stage board, long text, loading/errors, and empty views.

Regression-test source covers the pure pipeline model, status-update payload/results, and server-rendered view semantics. Manual checks are still required for native selectors/dialogs, focus, asynchronous transitions, restart persistence, and visual layout. No dependencies were installed and no tests, type check, build, or app runtime were executed during this implementation, per the code-only instruction.

## Current interview stage and remaining workflow scope

The application has an optional explicit current interview stage, HR, Behavioral, or Technical, editable from its application form. Existing records default to unspecified rather than an inferred HR round. Moving the application between main stages preserves this field; it is shown as badges only in Interview. It is separate from scheduled/completed/canceled interview records and does not imply a round is complete.

The board redesign itself did not implement resume-step tracking or interview preparation. The current detail routes are [SPEC-007](007-resume-stage-application-details.md) and [SPEC-008](008-resume-library.md) for Resume, and [SPEC-009](009-interview-application-progress.md) for Interview. Interview preparation has saved round statuses, practice questions and answers, and per-round notes. The round opened in the preparation workspace does not change the saved current interview-stage badge.

Source regression coverage includes renamed stages, badges, disabled dragging, legacy status mapping, preserved dates/history/resume drafts, reopening, and migration rollback. No checks or app execution were performed for this redesign.
