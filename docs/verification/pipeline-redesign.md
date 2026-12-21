# Pipeline redesign source evidence

Implemented in source with no installs, environment startup, tests, type check, build, or app execution.

Changes include six canonical stages, version-four legacy mapping, an optional explicit current interview stage, compact position-first cards, desktop drag-and-drop through the existing guarded update action, keyboard/touch Move menus, and equal-width columns that wrap with the available content width. Existing record IDs, dates, timestamps, history, and resume drafts are preserved by the migration design.

Added regression source for stage contracts, current-type badges, busy dragging, successful migration/reopen, preserved resume/history data, and all-or-nothing rollback. Existing status-action, board/filter, and storage tests were updated to the new stage names and schema version.

Local verification must cover wide/small windows and zoom, long Vietnamese titles, container-query fallback, no horizontal stage scrolling, drag success/failure/cancel/external input, keyboard and touch menus, focus after a filtered move, data upgrade/reopen, and storage-failure rollback. Back up the closed app's database before startup. No runtime verification or screenshot-parity claim is made.
