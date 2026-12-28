# SPEC-003 — Dashboard and application activity

Status: Implemented in source; local verification pending.

## Outcome and references

Provide a truthful overview of saved applications, scheduled interviews, and open follow-ups, with a chronological application activity record. Builds on [SPEC-002](002-application-pipeline-and-detail.md), using the [shared design system](../../design/DESIGN.md) and [reference contract](../../design/SPEC-002-003.md).

## Approved behavior

### Dashboard

Dashboard is the initial destination, alongside Pipeline. Totals include every tracked application, including Rejected and Discard applications. Counts and percentage shares use all six saved statuses, with zero shares for an empty dataset. No active-only definition, goals, trends, or scores are inferred.

Upcoming means every scheduled interview whose saved UTC instant is at or after the computer's current time, without a fixed future cutoff. Completed, canceled, past, and orphaned entries are excluded. Open next steps and follow-ups include overdue and undated entries, ordered by due date with undated entries last. Personal notes and done entries are excluded. Changing an application's status does not implicitly cancel interviews or complete follow-ups.

Stage summaries open the filtered pipeline. Interview and follow-up summaries open their application. Loading, empty, and failure states are distinct. Refresh and window focus reload the snapshot; a minute timer advances the upcoming-time boundary without inventing activity.

### Interviews

An application can have multiple interviews. Each has a title, date, 24-hour time, timezone, UTC offset, scheduled/completed/canceled status, and optional notes. Editing reschedules the same record and preserves its creation timestamp. Status edits explicitly allow completion, cancellation, or reopening.

Timezone defaults to the computer's zone. The offset initially uses today's computer offset and must be reviewed for the interview date. New schedules and schedule changes must round-trip through the named timezone. Invalid dates, nonexistent local times, and incorrect seasonal offsets are rejected. An explicit offset selects the intended occurrence of a repeated clock hour.

The saved UTC instant and wall-time fields are retained rather than recalculated on reads. Status, title, and notes edits retain that instant when the schedule is unchanged, even if installed timezone rules have since changed. A schedule change must validate against current rules. Interview history includes a stable interview ID, title snapshot, and before/after schedule or status details.

### Activity and personal entries

The main service records application creation, stage changes, other edits, interview changes, and personal-entry mutations. System events are read-only through the UI and bridge. Application status changes and other field edits produce separate events when both occur. No-op saves do not change timestamps or create events. Existing applications receive no fabricated or reconstructed history.

Personal notes, next steps, and follow-ups can be created, edited, and deleted. Entry kind is fixed after creation. Next steps and follow-ups have optional date-only due dates and explicit open/done state. Notes have neither a due date nor a completion state. System history records mutations without copying note bodies. Personal entries appear at creation time; subsequent edits create separate system events rather than moving the original entry.

Timeline ordering uses timestamp and stable ID tie-breakers. System event times display in the computer's timezone. Scheduled interviews display their saved date, time, zone, and offset. Deleting a personal entry retains its system events. Deleting an application removes its interviews, personal entries, and history after a clear cascade warning.

## Data and security

[Schema version two](../database-migrations.md) preserves version-one application rows and timestamps. Application/activity mutations and audit events share one SQLite connection and transaction. Audit failure rolls the mutation back. Ownership is checked for every child operation; foreign keys cascade application deletion atomically.

The renderer uses narrow typed clients and preload operations. Main validates sender, strict payloads, domain rules, and ownership. SQL remains parameterized. Data stays local with existing sandbox, network, permission, and navigation restrictions. No dependencies, providers, accounts, backend, sync, calendar integration, notifications, or new privileges are added.

## Acceptance and verification

Source regression coverage includes zero/real dashboard counts, upcoming boundaries, overdue/undated follow-ups, timezone gaps/repeated hours, migration preservation and rollback, atomic audit failures, ownership, cascade deletion, file-backed reopening, and form semantics. The [original implementation record](../verification/spec-003.md) reports that the tests were not run as part of that change. It does not establish a result for current main.

For local acceptance, run the relevant checks and review keyboard/dialog focus, unsaved-change guards, loading and storage failures, long Vietnamese text, narrow layouts, date handling, restart persistence, and migration failure recovery. Close the app and make a consistent backup before upgrading an existing profile. See [current migration guidance](../database-migrations.md#backup-and-recovery).

## Out of scope and retained future requirements

CV intake, AI-provider configuration, fit/ATS scoring, CV tailoring, question generation, answer feedback, compensation analytics, contacts/portal profiles, notifications, calendars, accounts, and sync remain separate work.

For the later mock-interview feature, preserve the user's requirement for two question sources: developer-supplied built-in common questions available by default, and personal questions users can add, edit, and delete. Users can practice questions from either source and retain editable STAR answers. Built-in content must remain separate so app updates do not overwrite personal questions or answers. This requirement is not implemented by SPEC-002 or SPEC-003.


## Pipeline redesign compatibility

Dashboard stage counts and filters use Backlog, Resume, Interview, Offer, Rejected, and Discard from the shared contract. Version-four migration retains old event summaries verbatim; historical references to old stage names remain historical facts. The optional current interview-stage field is explicit application progress, not a scheduled interview state or a claim of completed practice.
