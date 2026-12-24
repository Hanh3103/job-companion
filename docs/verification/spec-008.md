# SPEC-008 verification evidence

## Status

Source implementation and static review only. No dependencies were installed; no project code, tests, type check, build, Electron app, native picker, clipboard operation, database migration, or reset was run. No real/local database was accessed. Runtime correctness and visual fidelity require local verification.

## Implemented source

- HTML-derived Resume library and split PDF/LaTeX editor, retaining Job Companion branding, local SVG icons, and theme tokens.
- Per-master reviewed text/notes and application selection, without unrelated global text fallback for matching/copying.
- Trusted narrow IPC, bounded PDF staging until Save, expiry/reload cleanup, strict schemas, atomic saves, revision checks, idempotent save replay, and in-editor reconciliation of unconfirmed saves.
- Actual tailored upload metadata/stage colors, independent idempotent Copy to Master, confirmed removal, referenced-master archive/restore, real usage counts, and opaque upload versions.
- Atomic schema-seven migration with separate legacy text/file imports and isolated demo cleanup/rollback.

## Review corrections

Source review surfaced stale tailored replacement, staged-byte cleanup, long filename handling, library failures hiding drafts, uncertain save recovery, missing refresh controls, ambiguous copy retries, and missing master update dates. Source changes address these findings. This is not runtime evidence.

## Regression source

The suite covers strict payloads/limits, separate raw/reviewed sources, metadata-only listing, reopen, idempotent save replay, stale revisions, atomic file replacement rollback, independent/idempotent copies, actual usage counts, archive/restore/deletion restrictions, application cascades, stale upload versions across replacement/delete/re-upload, independent legacy imports, migration rollback, dirty/unconfirmed editor state, truthful row labels/stage colors, and demo library cleanup/rollback. Existing migration fixtures and the suite entry were updated for schema seven.

## Local verification required

1. Back up the closed normal profile and begin in isolated Demo mode.
2. Run the repository's existing type check, tests, and build. No successful execution is claimed here.
3. Exercise PDF only, LaTeX only, both, and reviewed-text-only entries. Check file cancel/clear/replacement, source-clear confirmation, limits, clipboard failure, persistence, failed-save retention, save retry, and Check saved copy with later edits.
4. Check Back/Cancel, sidebar and window-close dirty guards, responsive layout, long Vietnamese text/filenames, focus/dialog behavior, labels, contrast, stage colors, and persistent Demo indication.
5. Verify master selection/clearing, archived selection, missing reviewed text, selected-master matching, unchanged drafts/uploads/statuses/applied dates, and library errors while editing healthy drafts.
6. Verify stale actions require refresh/new confirmation, copies do not duplicate on retry, and newer uploads cannot be overwritten/removed by stale versions.
7. Exercise migrations and failed reset/rollback with temporary fixtures, never a live database, and verify normal-profile isolation.

Additional source review addressed late Strict Mode draft reads, options-list failure blocking a confirmed master, retry-history reconciliation, and stale file metadata enabling Record as applied. New-date writes now verify the current upload UUID within the application/audit transaction; regression source checks missing/stale file rejection and unchanged application dates on failure.

A rejected recorded-applied write reloads file metadata without clearing the entered date. If the upload changed, the UI requires an explicit acknowledgement of the current file before enabling another confirmation.

## Editor layout correction, Dec 24

Scoped CSS removes the shared outer form card, adds header/footer inset spacing, stops the PDF card from stretching to the LaTeX card height, and bounds the LaTeX textarea with internal scrolling and vertical resizing. Source typography overrides the later shared textarea rule. Existing section padding and responsive column breakpoints remain in place; no editor behavior or persistence code changed.

This correction was reviewed from source only. Local visual checks remain pending at desktop and narrow widths and increased zoom, including keyboard focus visibility, long LaTeX scrolling/resizing, and access to reviewed text and footer controls. No app, tests, type check, or build was run.

The shared Resume heading, storage subtitle, and banner divider are hidden only while the master resume editor is present. The editor heading, Back/Save controls, Demo banner, Resume library header, and other page headers are unchanged. This is a source-only CSS change; local visual confirmation remains pending, and no app, tests, or build was run.
