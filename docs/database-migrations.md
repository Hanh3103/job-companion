# Local database migrations

## Current schema and upgrade paths

The current schema is version 13. It combines applications and activity, the Resume library, Interview preparation, Journal data, and Question Bank data, and supports upgrades from both pre-merge version-seven histories and earlier versions through version thirteen. A new database runs the early migrations through version six, applies the combined version-eight migration, then applies versions nine through thirteen; it does not stop at version seven. See [version eight](#version-eight-merged-resume-library-and-interview-schemas) for compatibility, [version eleven](#version-eleven-remove-the-legacy-base_cv-slot) for the legacy table removal, and [backup and recovery](#backup-and-recovery) before opening an existing profile with a newer build. The version sections below record migration behavior, not current test or migration execution results.

## Version two

SPEC-003 adds application_events, interviews, and application_entries with application-owned foreign keys and ON DELETE CASCADE. The existing applications table, JSON payloads, IDs, and timestamps remain unchanged. Indexes support per-application chronological reads. No historical events are backfilled.

The existing database remains applications.sqlite under Electron's user-data directory. Opening enables foreign keys, WAL, and a busy timeout. A version-zero database creates the original applications table and the new tables in one transaction. Version-one databases add only the new tables and indexes. The user_version advances to two only inside the successful migration transaction. DDL failure rolls back and closes the connection without resetting applications. Version two reopens without rerunning the migration; unsupported future versions are rejected.

Application writes and audit events share a synchronous transaction on the same connection. Entry and interview writes use that connection too. Failure during an audit insert or deletion cascade rolls the whole operation back. Events have no update/delete operation in the bridge; application deletion deliberately cascades them.

## Backup and recovery

Before first startup with a newer build, fully close the app and make a consistent backup of the matching profile database. Preserve the database and any existing SQLite sidecar files together, or use a consistent SQLite backup. Do not copy only the main file from a running app. The app does not provide a backup or restore workflow.

There is no downgrade migration. Older binaries reject schemas newer than they support. To return to an older binary, close the app and restore a matching pre-upgrade backup, retaining the upgraded files separately. This discards changes made after that backup; it is not a merge. Never delete the database or lower `user_version` as a migration workaround.

## Saved interview times

Persist both the UTC instant and explicit wall date/time, timezone, and offset. On reads, validate their fixed-offset agreement without consulting current timezone rules. Creation and schedule changes validate the named zone and offset against the runtime's rules. Other edits preserve the saved schedule. Follow-up due dates remain date-only strings and are not converted to UTC.

## Version three

Version three added the `base_cv` and `cv_drafts` tables. The legacy profile-wide `base_cv` slot was later superseded by Resume library masters and removed in [version eleven](#version-eleven-remove-the-legacy-base_cv-slot); `cv_drafts` remains the per-application draft store. Visible navigation is Resume.

## Version four, pipeline redesign

Map Saved/Wishlist to Backlog, Applied to Resume, Interviewing to Interview, and Withdrawn to Discard. Offer and Rejected retain their names. Already-current names are left unchanged. Applied dates are retained; Resume is not evidence that the application was never submitted.

The migration rewrites only the status field in affected application JSON inside one transaction, then advances user_version to four. IDs, other fields, creation/update timestamps, existing activity summaries, schedules, entries, and resume drafts are untouched. The optional current interview-stage value defaults to empty when reading older records. No HR round, current type, submission date, or historical event is inferred. Unsupported statuses or invalid JSON abort and roll the status changes back. Reopening version four does not rerun the migration. Older application binaries cannot open the upgraded database.

Before first startup, close the app and make a consistent database backup as described above. This migration and its source tests have not been executed here.

## Versions five and six

SPEC-007 adds bounded local resume_files BLOB storage in version five and per-application resume_progress in version six. Files and progress cascade with their application; legacy global master text and file remain independent and are not parsed.

## Version seven, pre-merge Resume library branch

One pre-merge branch introduced `master_resumes`, `master_resume_files`, and `application_master_resumes`. Master files cascade with their owners, and application links cascade when the application is deleted. A referenced master cannot be deleted. Master revisions and last-save operation identities protect edits/retries; opaque tailored upload versions keep replacement, removal, and copy operations tied to the intended file.

That branch migrated legacy text and the global master file independently in one transaction, preserving timestamps, bytes, and legacy rows. It did not infer application/master links, rewrite application JSON or history, or reattach tailored files to different applications. The version-eight migration reuses these import rules only if the library is absent, and preserves an existing complete library. The other pre-merge branch used version seven for Interview preparation; neither is the current schema.

## Version eight, merged Resume library and Interview schemas

The two pre-merge branches independently used version seven. One contains the Resume library tables and upload-version column; the other contains Interview progress, preparation notes, personal questions, and practice answers. Version eight completes both features in one transaction after the existing migrations through version six.

An existing complete library is retained without rerunning its imports or changing master IDs, application links, file bytes, revisions, timestamps, or upload-version UUIDs. If the library is absent, the original library migration imports legacy text and files independently. An incomplete library schema fails without advancing the version. Interview tables and their index are created only if absent, preserving existing Interview records. Both features and user_version=8 commit together or roll back together. Reopening version eight does not repeat either migration.

The demo database guard uses the same current-version constant as database startup. Demo reset clears both features inside the existing isolated-profile transaction. Older version-seven binaries cannot reopen version eight. Before first startup, close the app and make a consistent backup as described above; never lower user_version or delete tables to change branches.

The added regression fixtures cover fresh databases, both version-seven histories, an already-combined version-seven database, reopen stability, rollback, incomplete schemas, and future-version rejection. No database, test, type check, build, or application was executed during this source-only repair.

## Version nine, journal storage

Version nine adds `journal_records`, `journal_positions`, `journal_timeline`, `journal_operations`, and their date/update indexes in one transaction when the journal schema is absent. Existing application, Resume, and Interview rows are unchanged. Reopening version nine does not repeat the migration.

## Version ten, journal position audit

Version ten adds `created_at` and `updated_at` columns to `journal_positions`, records the migration timestamp for existing positions rather than inferring their past creation time, and adds the review-history index. If part of the journal schema exists without all four tables, the migration fails without reconstructing or resetting data.

## Version eleven, remove the legacy base_cv slot

Version eleven drops the retired `base_cv` table in its own transaction after all earlier migrations, including the version-eight import that copies nonblank legacy text or notes into `master_resumes` when the Resume library was absent. The migration does not change `cv_drafts`, Resume library masters or files, application rows, Interview data, Journal data, or audit history.

If `base_cv` is already missing at an earlier schema version, the migration fails without resetting data and leaves the version unchanged. Any failure while dropping the table, including a foreign-key dependency, rolls the transaction back and leaves version ten and the legacy row intact. A new database runs through version eleven and has no `base_cv` table. Older binaries cannot reopen version eleven; close the app and make a consistent backup before upgrading, and restore a compatible backup to downgrade. Demo reset no longer references `base_cv` because the table is absent at the current schema version.

Regression coverage includes fresh database schema shape, version-ten upgrade with preserved application, draft, and file rows, missing-table rejection, drop rollback, and version-seven upgrade importing legacy text before the table is dropped.

## Version twelve, position-owned journal notes

Version twelve adds relational position ownership without changing application, Resume, or Interview storage. It adds explicit position title, start/end dates, target role, archival state, and historical-reference state to `journal_positions`, then creates `journal_notes`, `journal_reviews`, `journal_review_positions`, and `journal_review_evidence` with foreign keys and position/date indexes.

Day entries and weekly reflection sets become notes owned by their explicit saved position. Each weekly result and review achievement becomes a separate ordered note with its own evidence date and saved position-title snapshot. A recap's position never overrides its results. Review sections explicitly associate reflections and talking points with one position or Unassigned. Existing review-wide text and role strings remain review-wide; the migration does not distribute them based on achievements or role names. The review editor provides a separate Notes belong to choice for new position-owned text.

```mermaid
erDiagram
    journal_positions ||--o{ journal_notes : owns
    journal_records ||--o{ journal_notes : versions
    journal_records ||--o| journal_reviews : versions
    journal_reviews ||--o{ journal_review_positions : contains
    journal_positions ||--o{ journal_review_positions : scopes
    journal_review_positions ||--o{ journal_review_evidence : includes
    journal_notes ||--o{ journal_review_evidence : supplies
```

The migration preserves original aggregate keys, revisions, creation/update timestamps, nested public IDs, ordering, operation receipts, explicit Unassigned values, saved title snapshots, tombstones, and out-of-window achievements. Repeated legacy nested IDs receive distinct deterministic internal identities without rewriting their public IDs. A missing historical position becomes a marked historical reference with unknown dates, not a selectable invented timeline interval. Foreign keys restrict deleting referenced positions.

The original `journal_records` payloads remain a synchronized compatibility mirror, not a frozen text archive. Reads reconstruct content from relational tables; saves update the mirror and relational rows in the same transaction as the aggregate revision and operation receipt. Deleting a day clears both content copies while retaining the tombstone revision. Position field extraction triggers keep the existing position write surface synchronized. Saved-source counts query relational notes and continue to use saved revisions, item-level attribution, all seven days for weekly inventories, and the existing 200-item revision-inventory cap without truncating counts.

All new DDL, position columns, backfill, relationship checks, and `user_version=12` commit in one `BEGIN IMMEDIATE` transaction. A failure rolls back version twelve without reconstructing partial data. This does not make earlier migrations part of that transaction. Version eleven and its legacy-table behavior are unchanged. Close the app and make a consistent profile backup before first startup; no automatic backup, recovery, or downgrade workflow is added.

The Day and Week screens follow the supplied HTML's compact title rows, local SVG icons, card spacing, weekday summaries, result grid, growth fields, assistant footer, and expandable history. Date/position navigation remains available in compact disclosures. No external font/CDN dependency, simulated AI result, PDF export, or Year date controls are introduced.

Regression coverage includes v11 backfill and reopen, mixed and missing position ownership, duplicate/null child IDs, hidden review evidence, receipt replay, rollback, tombstone/source cleanup, explicit scoped notes, immutable saved titles, and missing evidence links. These tests were added but not executed; builds, type checks, and application code were not run.

## Version thirteen, Question Bank tables

Version thirteen adds `personal_question_categories`, `master_answers`, `answer_variants`, and `mock_answer_drafts` with `IF NOT EXISTS` in one transaction. Existing application, Resume, Interview, and Journal rows are unchanged. A version-twelve Journal database gains the Question Bank tables, and a version-nine Question Bank database from the other feature branch advances through the Journal migrations before receiving the same tables. Reopening version thirteen does not repeat the migration. Older binaries reject version thirteen; close the app and make a consistent backup before upgrading, and restore a compatible backup to downgrade.
