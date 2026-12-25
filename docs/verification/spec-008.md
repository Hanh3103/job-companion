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

## PDF reopening and duplicate choices, Dec 24

Source changes add one reusable Replace/Rename dialog to master and tailored PDF upload flows, matching active and archived masters plus current tailored uploads. Matches are normalized filename plus exact byte count, not content equality. Same-editor master replacements remain unsaved until Save. Cross-entry and tailored replacements are explicitly immediate, file-only, and revision/version guarded. Canceling a candidate preserves the earlier editor attachment. Record as applied still requires the current tailored upload UUID.

Open PDF uses a main-owned random temporary copy and the OS default viewer, with an explicit disclosure that originals are unsanitized and the viewer is outside the app. Sender/frame validation, bounded reads, PDF signatures, opaque references, two-live-stage/15-minute bounds, exact retry receipts, and cleanup remain in main. POSIX private modes do not establish Windows ACL protection or encrypt stored files. Cleanup is best effort on exit and, for old sessions confirmed inactive, on a later PDF open. Locks, crashes, and PID reuse can leave copies longer. No schema version, dependency, lockfile, CSP, or permission changes were made.

Read-only review corrected candidate cancellation, tailored tokens reaching master saves, stale revisions, expired-stage use before timer callbacks, rejected-setup retry, receipts being replayed as a different operation, duplicate writes after lost responses, and definite validation errors blocking file reselection. This is source inspection, not evidence of execution.

New `tests/libraryPdfFiles.test.tsx` source covers strict identities/filenames; global active/archive/tailored matching and hidden legacy exclusion; same-size different contents; conservative Unicode/case handling; atomic collision rechecks and stale approvals; file-only replacement and rollback; preserved links/text/application rows; upload-version rotation; two-stage cancellation, sender binding, wall-clock expiry, reload invalidation, and receipt metadata; private random viewer copies, launch/setup failure, cleanup, and safe retry; and dialog/row labels. These tests have not been run. Existing tests and runtime flows are not claimed to pass.

Additional local checks remain required, using fictional files and an isolated profile only.

1. Complete type check, authored/existing regressions, and normal build locally. No commands have been run on the user's behalf.
2. Upload a PDF, save, reopen the app, and use Open PDF from the library, application cards, and editor. Check staged opening too. Verify default-viewer association failures, Windows file locks, normal exit, crash-left copy cleanup, denied/stale owner identities, 32-copy cap, and denied renderer navigation without exposing paths or bytes to the renderer.
3. Exercise same name/size with different bytes, same name/different size, case/Unicode-equivalent names, active/archive/tailored matches, and multiple matching owners. Verify the displayed target and immediate-versus-on-Save wording before every replace action.
4. Cancel a second PDF candidate and confirm the first staged attachment and all unsaved text remain. Rename to a conflicting name, invalid path/reserved basename, and valid new name. Verify only the library filename changes.
5. Replace the current master on Save, another master immediately, the current tailored upload immediately, and a different application's upload immediately. Confirm stored text, notes, titles, archive state, selection links, application dates/statuses/drafts, sibling copies, and the current editor's attachment remain unchanged except for the explicitly selected file. Confirm the applied-date dialog detects an updated tailored version.
6. Change an owner or introduce a collision after selection but before save; expire/reload during native picker or file I/O; force a rollback; lose a response and retry the exact action. Verify version guards, no duplicate write, bounded receipts, retained editor values, definite-rejection recovery, and no cross-destination stage reuse. After an uncertain response followed by cancel, reload actual saved metadata before recording an application.
7. Verify keyboard focus, Escape/Cancel while busy, narrow dialog widths, long Vietnamese names, screen-reader labels, and unchanged LaTeX/PDF-extraction/PDF-file section order. No local visual, accessibility, OS-viewer, packaging, dependency-audit, or integration result is claimed.
