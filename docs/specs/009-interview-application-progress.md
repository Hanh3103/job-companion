# SPEC-009 · Interview-stage application progress and preparation

Status: Implemented in source; local verification pending.

## Outcome and entry

Open an Interview-stage application from the pipeline (double-click or accessible title button), the Dashboard, or the application selector to reach a dedicated interview preparation screen. The route follows the same contextual-header and application-switching pattern as [SPEC-007](007-resume-stage-application-details.md).

Resume-stage applications keep the SPEC-007 screen. Other stages keep their existing details, CV draft, and activity screens. From this screen the user can still edit or delete the application, switch applications, manage scheduled interviews and activity, and use the existing per-application CV draft. Preparation actions do not move pipeline stages, submit anything, contact employers, or create recruitment history events.

The supplied `Application Progress & Prep — CareereLift` HTML is a visual and layout reference only. Its example companies, positions, dates, salaries, experience levels, fit percentages, AI suggestions, feedback, and mock answers must not become saved or displayed data. Do not import its CDN scripts, fonts, Tailwind runtime, direct DOM handlers, or demo state mutations.

## Reference interpretation and exclusions

- Keep Job Companion tokens, local fonts/fallbacks, local SVG icons, crimson primary actions, forest-olive secondary/focus treatment, warm surfaces, and status colors.
- The reference's Resume branch is already defined by SPEC-007. SPEC-009 adds the Interview branch: interview-round progress and a preparation workspace with Mock interview and Prepare notes. Resume controls stay on the Resume-stage screen.
- The reference's AI resume suggestions, AI fit score/dimensions, AI feedback, and mock prompt arrays are excluded. No AI provider, API key, scoring, generated answer, or simulated feedback is added.
- Job details reuse only saved application fields. Current data has no salary or experience-level fields; omit those example pills rather than inventing or adding fields in this spec.
- Personal notes and follow-ups in Activity remain separate from the per-round preparation notes defined here.

## Screen

### Contextual header

Match the compact SPEC-007 header: Back/Pipeline button, position, stage pill, company, deadline, offline desktop indicator, and application selector. Only saved application values are shown; empty deadline reads "Not specified". The header wraps without clipping at the desktop minimum width of 360 px.

### Application progress

Show the three interview rounds in contract order: HR, Behavioral, and Technical. Each round row contains:

- A labeled round button showing its number and name. Activating it makes that round the active workspace round; the active row has a visible text badge and highlight, not color alone.
- A labeled native status dropdown for that round.
- Mock interview and Prepare notes buttons with text labels and decorative local icons. They activate that round and open the corresponding workspace tab.

The active workspace round initializes from the saved `interviewStage` when present, otherwise HR. Switching rounds here is view state only. It does not rewrite `interviewStage`, create an event, or change a pipeline stage; the saved value remains editable through Edit application.

Each round status dropdown offers these manual tracking labels plus an Auto option:

| Manual choices | Tone category |
| --- | --- |
| Not scheduled | neutral |
| Preparing | info/peach |
| Coming up | caution/yellow |
| Passed | positive/green |
| Failed | negative/red |

Manual labels are user-entered tracking labels. They do not schedule interviews, create activity, imply employer outcomes, or move stages. Selecting Auto clears that round's override.

Auto derives its displayed value from real saved interview records linked to the round (see the optional interview round field below), using the current time:

| Condition for linked interviews | Auto label |
| --- | --- |
| A `scheduled` interview starts at or after the current time | Coming up |
| Otherwise, a `completed` interview exists | Completed |
| Otherwise, a `scheduled` interview starts before the current time | Scheduled time passed |
| Otherwise, a `canceled` interview exists | Canceled |
| No linked interview exists | Not scheduled |

Auto-only labels (Completed, Scheduled time passed, Canceled) are workflow facts, not manual choices. They use neutral tones and never imply Passed. Recompute Auto values on load and window focus; scheduling or editing an interview in Activity refreshes them without discarding preparation drafts.

Status changes autosave through validated trusted IPC, one write per round, and persist per application and round. While saving, disable conflicting mutations, retain the chosen value, and return focus to the originating dropdown only if the user has not moved elsewhere. A failed or unconfirmed save keeps the selection and dirty state with Retry and Reload saved controls. A load failure shows Unavailable instead of a guessed label. Pending/failed status changes participate in navigation, application-switch, and window-close dirty guards.

### Preparation workspace

A tablist with underlined local-token styling contains only Mock interview and Prepare notes on this screen. Both tab panels stay mounted while hidden. Use tablist/tab/tabpanel semantics, Arrow Left/Right and Home/End navigation, roving tab stop, and a visible focus ring. The initial tab is Mock interview.

#### Mock interview

Show the active round badge ("Round: HR", "Round: Behavioral", or "Round: Technical") and the selected question's source badge (Built-in or Personal).

Questions come from two separate sources:

1. **Built-in question bank.** Developer-supplied, local, read-only common questions available by default, with at least one question for each round. Built-ins ship as static source content with stable IDs; no network, provider, or sample-candidate data is involved.
2. **Personal questions.** User-created questions stored in SQLite, with a required trimmed prompt (up to 500 characters) and one round/category (HR, Behavioral, or Technical). Users can add, edit, and delete personal questions. Built-ins never expose edit or delete controls. Built-in definitions are stored separately from personal rows so app updates cannot overwrite personal questions or saved answers.

Provide a labeled native Practice question selector grouping Built-in and Personal questions for the active round, plus Next question to cycle within that round (wrapping; deterministic built-in order then personal creation order with ID tie-breaker). Each question prompt renders as plain text with preserved wrapping. If no question exists for a round, show an explicit empty state instead of fabricated prompts.

Editing personal questions uses an accessible dialog or editor with Question and Round fields, field validation, Save/Cancel, and visible focus. Cancel or discard leaves saved rows unchanged. Deleting a personal question requires confirmation naming the loss of its saved practice answers across applications; cancel changes nothing. Successful deletion removes the question and its practice answers atomically. A failed write keeps existing rows and input and offers retry.

The practice area shows the selected prompt and four labeled multiline STAR sections: Situation, Task, Action, and Result. Each section is optional, preserves Unicode and line breaks, and is capped at 10,000 characters. A Save practice answer action explicitly persists the four sections for the current application and question; creating an empty answer is allowed. Saved answers reload per application and question and are never shared between applications.

There is no Get AI feedback button, AI Feedback box, score, or generated critique. Helper text states that answers are saved locally for practice only. Switching questions, rounds, or applications while an answer is dirty, or navigating/closing the window while dirty or saving, uses the existing unsaved-change/close protection. A failed answer save retains the draft with retry. Loading, saved, empty, and failure states are distinct.

#### Prepare notes

Two labeled multiline fields apply to the active application and round:

- Questions to ask the interviewer.
- Key talking points and interview prep notes.

Each field is optional, preserves Unicode and line breaks, and is capped at 10,000 characters. Save prep notes explicitly persists both fields for the current application and round; successful save shows a dismissible local status/notice only after persistence. Loading, empty, saved, and failure states are distinct. Failed saves retain both fields with retry. No example prompts, notes, or AI text are prefilled.

Unsaved notes or in-flight saves guard application switching, Back/Edit/Delete navigation, round changes, and window close. Changing rounds with dirty notes uses the existing Keep editing/Discard confirmation; discarding leaves previously saved notes intact. Saving prep notes does not alter the application row, timestamps, pipeline stage, or audit events, and does not merge into Activity notes.

### Job details

Reuse the saved-fact Job details structure from SPEC-007:

- Location/work-mode pill only when saved.
- Role summary from saved `jobDescription` or "No job description saved."
- Key requirements from saved `positionRequirement` or "No position requirements saved."
- Posting metadata from existing fields: employment type, company type, source/submission route, saved date, inert application link, location category, location, work mode, required languages, and applied date. Blank optional values read "Not specified".
- Edit application and Delete actions remain available.

Do not add salary, experience-level, company-logo, or invented posting metadata. Application links remain inert text; no browser navigation is added.

### Preserved flows

The existing Activity and planning panel remains below the screen. Creating or editing interviews there is unchanged except for the optional round field. An optional collapsible CV draft editor (same pattern as SPEC-007) keeps the existing per-application draft save/delete and dirty guards available without adding another workspace tab. Application switches, delete confirmation, unsaved-change dialogs, notice dismissal, Demo banner, and workspace navigation behave as before.

## Data and storage

The original Interview branch introduced these four tables in its version-seven schema. On current main, the [version-eight reconciliation](../database-migrations.md#version-eight-merged-resume-library-and-interview-schemas) brings Interview and Resume library storage together.

| Table | Purpose and ownership |
| --- | --- |
| `interview_progress` | Manual round-status overrides keyed by application and round (`HR`, `Behavioral`, `Technical`). Rows cascade on application deletion; Auto removes the row. |
| `interview_prep_notes` | Per-application, per-round questions-to-ask and talking-points text plus updated time. Cascades on application deletion. |
| `personal_questions` | Profile-scoped user question bank rows with UUID, round, prompt, created/updated times. Built-ins are not stored here. |
| `practice_answers` | Per-application, per-question STAR sections keyed by application plus question source (`builtin` or `personal`) and stable question ID. Cascades on application deletion; personal-question deletion removes its answer rows in the same transaction. |

Existing interviews gain an optional strict `round` field (`''`, HR, Behavioral, or Technical) inside their saved JSON payload, defaulting to empty for existing records without rewriting them. The interview form adds a labeled optional Interview round selector; Activity display shows the round only when saved. This supports Auto derivation without inferring a round from titles. Personal question deletion and answer removal must roll back together on failure; invalid or stale operations cannot delete another application's or question's data.

Migrations and demo behavior:

- Existing databases at versions 1–6 run the applicable earlier migrations, then the version-eight reconciliation. Both pre-merge version-seven histories upgrade to eight. The migration keeps a complete existing library and its upload versions, imports the legacy sources only when the library schema is absent, and creates any missing Interview tables. Existing records and history are retained. The version-eight changes and version bump commit together or roll back together; on failure the connection closes.
- Builds supporting only version seven or earlier cannot open a database at version eight. Close the app and back up the database and sidecars before first startup. Restore a compatible pre-upgrade backup to downgrade; never edit `user_version`.
- Demo profile validation requires schema eight. Explicit demo reset clears interview progress, prep notes, personal questions, and practice answers, as well as the Resume library, in the existing isolated transaction. A new fictional Interview seed links the scheduled interview to its saved interview stage. Existing demo edits are retained until an explicit reset.

## Architecture and security

Follow the feature-based Model–View–Presenter boundaries in `docs/feature-architecture.md`. Add a dedicated renderer interview-preparation feature with views, a presenter for load/save/dirty/busy/focus coordination, a typed client, and pure model helpers for Auto status derivation. Add narrow shared contracts/channels, a frozen preload bridge, validated main-process handlers, and storage modules. Keep JSX and styling out of presenters and storage; reuse shared controls, tokens, and Icon rather than creating a second design system.

All IPC inputs use strict schemas and trusted sender checks. Validate application IDs, round enums, status choices, lengths, UUIDs, question source, and unknown fields. Reuse parameterized SQL and atomic transactions; no generic SQL, shell, filesystem, URL-opening, or provider bridge is added. Render all prompts, notes, questions, and answers as text, never raw HTML. Error messages are plain-language and never include record contents, SQL, or paths. No dependency, permission, network destination, or lifecycle script change is needed.

## Accessibility and responsive behavior

- Keyboard-only users can reach every round control, tab, question action, STAR field, and dialog action. Dialogs trap/restore focus; deleting a question or saving moves focus to a sensible remaining control.
- Every icon is decorative and accompanies visible text. Status tones always include readable labels and respect high-contrast/forced-colors behavior.
- The source styles lay out round progress cards in three columns above 900 px, two columns above 680 px through 900 px, and one column at 680 px or below. The practice and Job details grids stack at 800 px or below, independently of the round cards. Verify that content and actions wrap without horizontal scrolling, long-text clipping, or loss of Vietnamese diacritics.

## Out of scope

AI providers/keys, AI-generated questions, answers, feedback, scores, or resume tailoring; fit percentages and dimension scores; voice recording, transcription, or speech practice; automatic interview scheduling, calendar sync, notifications, or reminders; browser/portal navigation or automatic submissions; invented salary or experience fields; multi-user profiles, cloud sync, and backup/restore changes; and dependencies or remote assets. All remain separate future specs requiring the security gates in `docs/security.md`.

## Acceptance and local verification

- Verify that Interview-stage applications open this screen from the pipeline, Dashboard, and application selector. Resume and other stages keep their separate routes.
- Verify that displayed facts come only from saved data, without reference samples, invented salaries, scores, AI content, or prefilled answers.
- Verify that manual round labels save per application and round, Auto clears overrides, and retry, reload, and focus behavior match the status contract. Check future, past, completed, canceled, and unlinked interviews without inferring a pass or fail.
- Verify that saving an interview with an optional round persists and reloads correctly, existing interviews without a round remain readable, and Activity changes refresh Auto labels without losing prep drafts.
- Verify that built-in questions are read-only and separate from personal questions. Check personal question validation, cancellation, failure retention, answer cleanup, rollback, and application cascades. Verify that updates do not overwrite personal rows or saved answers.
- Verify that STAR answers persist per application and question, and prep notes per application and round, across restart. Check empty, loading, failure, retry, Unicode, multiline, and dirty-guard states. Check that round changes with dirty text confirm before discard.
- Verify that version-eight migration from both version-seven histories preserves existing rows, files, drafts, and activity, and that the demo guard and reset cover both schemas without touching normal data. Verify backup and restore guidance locally.
- Verify keyboard tab order, tablist arrow and Home/End keys, status focus return, dialog focus, high-contrast and forced-colors modes, long Vietnamese text, native selectors, and app-close guards on the desktop. Check the layout at 360 px and around the 680, 800, and 900 px breakpoints.

Source regression coverage includes [merged-schema migration and rollback](../../tests/mergedSchemaMigration.test.ts) and [interview layout rules](../../tests/interviewLayout.test.ts). See the [post-merge source verification record](../verification/post-merge-main.md). These source checks are not a passing runtime result. Local verification remains required for the cases above, including storage and IPC behavior, app restart, native controls, and the desktop layout.
