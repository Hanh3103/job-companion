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
