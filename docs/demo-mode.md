# Isolated Demo mode

Demo mode is a development-only alternative to running a downloaded fixture script against real data. No one-off importer is installed or run. Do not run the earlier add-examples.cjs importer for this workflow; delete your downloaded copy if you no longer need it.

## Launch

From the project folder with the existing dependencies installed, run:

~~~powershell
npm start -- --demo
~~~

The existing start command builds the app and forwards the flag to Electron. No additional dependencies are required. Do not use npm run dev for Demo mode: its watch launcher does not forward these flags, and a watch restart should never repeat a reset.

On the first demo launch, the app creates 13 fictional applications across six stages, three scheduled UTC interviews, and 18 personal notes/follow-ups. Creation and audit writes go through the existing validated services in one demo-only savepoint transaction. It does not invent prior recruitment events, AI scores, resumes, or real company data. Dates are relative to the first seeding time.

A seed marker inside the demo database makes reopening idempotent. Your demo edits persist, including deletion of examples. Reopening does not duplicate or restore them. Native window title and a sticky banner identify Demo mode on every screen.

## Isolation

Before app readiness, session creation, or the single-instance lock, Demo mode moves Electron's userData and sessionData into a separate marked demo-profile-v1 subdirectory. Only that profile's applications.sqlite is opened. Normal launches continue to use the original profile, do not initialize demo metadata, and do not seed examples. Demo mode never reads or copies your normal application or master-resume contents.

The profile guard checks the fixed directory, marker, actual SQLite connection, schema version, foreign keys, and file identity. Symbolic links, non-regular database files/sidecars, and multiply hard-linked files are refused before SQLite opens. An existing unmarked demo database is not adopted or erased. Existing sandboxing, denied permissions, blocked network/navigation, sender validation, and narrow application APIs remain in force. The only new preload value is a read-only boolean; there is no reset IPC, database-path API, generic executor, or new network capability.

This is data separation within the same desktop app and operating-system account, not an OS sandbox or encryption boundary. Do not paste private resumes into Demo mode if you want it to remain entirely fictional. Database/profile files remain local data under the same account's access controls.

## Reset

Close the demo window first. Then run:

~~~powershell
npm start -- --demo --reset-demo
~~~

A native dialog defaults to Cancel. Only explicit confirmation replaces the isolated profile’s applications, scheduled interviews, personal entries, history, resume drafts, Resume library data, and Interview preparation data. Deletion, reseeding, and the seed marker share one transaction; a write failure rolls all of them back. A later window-load failure can occur after a successful confirmed reset and is reported accordingly.

Reset without --demo is rejected. Demo/reset flags are rejected in packaged builds. Do not add --reset-demo to a watcher or default startup command. A reset command does not operate on an already-running demo window; close it first. No folder-recursive delete or normal-database reset is provided. Browser/session files in the demo profile are not cleared by database reset.

To return to normal data, close Demo mode and start normally:

~~~powershell
npm start
~~~

## Verification status

Source review and regression-test source only. No dependencies were installed and no tests, type checks, builds, Electron startup, native confirmation, reset, or real database access were executed here. Regression source covers flag rejection, profile/connection isolation, seed counts/idempotence, preserved normal database bytes, reset cascades/rollback, refused links/sidecars, and banner rendering. Symlink source tests are skipped on Windows where creating links may require privileges; hard-link checks have separate coverage.

Local verification must check Electron path/lock behavior, startup-argument propagation to the sandboxed preload, banner visibility while scrolling, native cancellation/confirmation, startup failure messaging, and preservation of a separately backed-up normal profile. Source review is not runtime evidence.

## Current schema and reset coverage

Demo operations require schema 11, using the same schema version constant as normal startup. Historical version-seven databases upgrade through the Resume/Interview merge and later migrations, including removal of the legacy `base_cv` table in version eleven; an older binary cannot reopen an upgraded profile. Switching branches does not reverse a migration. See [database migrations](database-migrations.md) for backups and recovery.

A confirmed Demo reset clears library masters, saved master PDF bytes, application/master links, tailored uploads, resume progress, and Interview preparation data (round progress, preparation notes, personal questions, and saved practice answers) in the same isolated transaction as applications, activity, and reseeding. A write failure rolls these changes back together. The seed adds no resumes or practice answers. Normal-profile records remain outside Demo operations. Database reset does not clear browser/session files or guarantee removal of temporary copies handed to an OS PDF viewer.
