# Local database migrations

## Version two

SPEC-003 adds application_events, interviews, and application_entries with application-owned foreign keys and ON DELETE CASCADE. The existing applications table, JSON payloads, IDs, and timestamps remain unchanged. Indexes support per-application chronological reads. No historical events are backfilled.

The existing database remains applications.sqlite under Electron's user-data directory. Opening enables foreign keys, WAL, and a busy timeout. A version-zero database creates the original applications table and the new tables in one transaction. Version-one databases add only the new tables and indexes. The user_version advances to two only inside the successful migration transaction. DDL failure rolls back and closes the connection without resetting applications. Version two reopens without rerunning the migration; unsupported future versions are rejected.

Application writes and audit events share a synchronous transaction on the same connection. Entry and interview writes use that connection too. Failure during an audit insert or deletion cascade rolls the whole operation back. Events have no update/delete operation in the bridge; application deletion deliberately cascades them.

## Backup and recovery

This migration has source tests but has not been executed in this change. Before first local startup, fully close the app and back up its user-data database. Preserve the database and any existing SQLite sidecar files together, or use a consistent SQLite backup. Do not copy only the main file from a running app.

There is no downgrade migration. An older version-one binary will reject a version-two database. To return to an older binary, close the app and restore the matching pre-upgrade backup, retaining the upgraded files separately. This discards changes made after that backup; it is not a merge. Never delete the database as a migration workaround.

## Saved interview times

Persist both the UTC instant and explicit wall date/time, timezone, and offset. On reads, validate their fixed-offset agreement without consulting current timezone rules. Creation and schedule changes validate the named zone and offset against the runtime's rules. Other edits preserve the saved schedule. Follow-up due dates remain date-only strings and are not converted to UTC.

## Version three

Resume support adds the base_cv and cv_drafts tables. The internal table names are retained for compatibility; visible navigation is Resume.

## Version four, pipeline redesign

Map Saved/Wishlist to Backlog, Applied to Resume, Interviewing to Interview, and Withdrawn to Discard. Offer and Rejected retain their names. Already-current names are left unchanged. Applied dates are retained; Resume is not evidence that the application was never submitted.

The migration rewrites only the status field in affected application JSON inside one transaction, then advances user_version to four. IDs, other fields, creation/update timestamps, existing activity summaries, schedules, entries, and resume drafts are untouched. The optional current interview-stage value defaults to empty when reading older records. No HR round, current type, submission date, or historical event is inferred. Unsupported statuses or invalid JSON abort and roll the status changes back. Reopening version four does not rerun the migration. Older application binaries cannot open the upgraded database.

Before first startup, close the app and make a consistent database backup as described above. This migration and its source tests have not been executed here.

## Versions five and six

SPEC-007 adds bounded local resume_files BLOB storage in version five and per-application resume_progress in version six. Files and progress cascade with their application; legacy global master text and file remain independent and are not parsed.

## Version seven, Resume library

SPEC-008 adds master_resumes, master_resume_files, and application_master_resumes. Master files and application links cascade with their owner; referenced masters cannot be deleted. Master revisions and last-save operation identities protect edits/retries. Every tailored upload replacement gets an opaque UUID version, so stale replacement/removal/copy cannot act on a newer file, even after deletion and re-upload.

All schema-seven DDL, upload-version backfill, independent legacy text/file imports, and user_version advancement share a transaction. The old base_cv text/notes and global master file become separate library entries without assuming their contents match. Original timestamps/bytes and legacy rows are retained. Existing tailored files stay attached to applications. No application/master links are inferred, no application JSON or history is rewritten, and no fictional data is added. Reopening does not duplicate imports; a failed migration rolls back the additions.

Before local startup, fully close the app and make a consistent profile backup, including sidecars. Try isolated Demo mode first. Schema-six and older apps cannot open schema seven. Switching branches does not downgrade a database. Restore a matching pre-upgrade backup to return to an older app; never manually lower user_version or delete tables to bypass compatibility checks.

No real/local database has been opened or migrated during this source-only change. Migration tests are source, not execution evidence.

## Version eight, merged Resume library and Interview schemas

The two pre-merge branches independently used version seven. One contains the Resume library tables and upload-version column; the other contains Interview progress, preparation notes, personal questions, and practice answers. Version eight completes both features in one transaction after the existing migrations through version six.

An existing complete library is retained without rerunning its imports or changing master IDs, application links, file bytes, revisions, timestamps, or upload-version UUIDs. If the library is absent, the original library migration imports legacy text and files independently. An incomplete library schema fails without advancing the version. Interview tables and their index are created only if absent, preserving existing Interview records. Both features and user_version=8 commit together or roll back together. Reopening version eight does not repeat either migration.

The demo database guard uses the same current-version constant as database startup. Demo reset clears both features inside the existing isolated-profile transaction. Older version-seven binaries cannot reopen version eight. Before first startup, close the app and make a consistent backup as described above; never lower user_version or delete tables to change branches.

The added regression fixtures cover fresh databases, both version-seven histories, an already-combined version-seven database, reopen stability, rollback, incomplete schemas, and future-version rejection. No database, test, type check, build, or application was executed during this source-only repair.
