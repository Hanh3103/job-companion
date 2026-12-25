# SPEC-006 verification evidence

## Status

Source implementation and source review only. No dependencies were installed, no project code was executed, and no audit, type check, test suite, build, Electron app, picker, clipboard, migration, or actual/local database operation was run.

## Implemented source

- Separate frozen PDF-import preload API with undefined-only requests, trusted sender/frame checks, post-await trust checks, parented native picker, and one active import.
- Bounded regular-file read with signature/extension checks, cancellation, a user-visible read deadline, and a cap of one outstanding underlying filesystem read. No renderer paths, URLs, or binary input accepted.
- Separate main-owned ESM worker entry for exact-version PDF.js, local matching PDF.js worker resolution, denied external data factory, text-only configuration, no viewer, resource/time limits, and sanitized-only schema-validated messages.
- Encrypted/password-prompt rejection, fail-closed encryption metadata checks, page/text bounds, no-text and low-text outcomes, and parser/page cleanup.
- Normalized common-PII redaction with explicit placeholders and counts. Adjacent phone runs are redacted conservatively; names and some locales/obfuscations remain possible.
- Reviewed-text draft population only, replacement confirmation, originating editor/operation checks, unchanged raw LaTeX/notes/attachments, existing dirty guards, and explicit Save.
- Updated build/dev source configuration for the dedicated ESM worker, pinned manifest dependency, upstream license, and implementation notes. Packaging remains paused.

## Regression source, not executed

Added tests for strict requests and responses, email/phone/URL/address/ID placeholders, Unicode normalization, split contiguous glyphs, adjacent phone clusters, raw/sanitized size bounds, successful sanitized drafts, encrypted metadata, missing encryption metadata, password-rejection cleanup, no selectable text, page bounds, cleanup failures, PDF signature/size checks, fictional temporary file reads/cancellation, stale editor identity, and dirty draft state preserving unrelated fields. Added the suite to the existing test entry.

These are authored tests, not passing-test evidence. Real PDF extraction, main IPC dispatch, timed worker termination, renderer replacement confirmation/cancellation, and packaged behavior still require integration verification.

## Dependency completion required

The manifest declares pdfjs-dist 6.5.438. The lockfile was deliberately not generated or fabricated because installation/execution was not authorized. Before running or distributing, resolve and review the lockfile under the existing ignore-scripts policy, inspect optional/transitive dependencies and licenses, verify available provenance/signatures, and perform a fresh full dependency audit. Do not infer vulnerability clearance from the version or license. See ../licenses/pdfjs-dist.md and ../repository-security.md.

## Local verification gates

1. Preserve the closed profile and existing local changes. Resolve/review the dependency lockfile and audit before enabling this import code. No forced upgrade or blanket script approval.
2. Run the existing type check, tests, and build when authorized. Verify dev restart waits for all three bundles and source imports use the ESM worker with its exact-version installed PDF.js worker.
3. In isolated Demo mode, import fictional selectable-text PDFs containing contact details, Unicode, columns, split text items, unfamiliar fonts/CMaps, and long layouts. Confirm best-effort warnings and sanitized-only frontend data.
4. Verify encrypted PDFs with ordinary and empty passwords both fail without asking for credentials. Verify malformed, image-only, oversized, too-many-page, and decompression-heavy inputs fail with fixed messages, no partial output, and resource cleanup.
5. Verify timeout actually terminates the parser worker. Verify sender reload/destruction cancels parsing. Stalled OS filesystem calls may finish later; ensure no accumulating reads/handles or renderer busy state. UNC/device/URI paths are rejected, but mapped network drives need OS-level review.
6. Check replacement confirmation, native-picker cancellation, import failure, changed/unmounted editor, keyboard focus, resizing, and busy guards. Existing reviewed text remains unchanged in every canceled, failed, or stale case. No data changes until explicit Save.
7. Inspect network traffic and logs using fictional fixtures. Confirm no document/PII logging, telemetry, asset fetching, provider calls, or unexpected parser-created requests. Review file-derived values only as inert text.
8. Verify clean-install and Windows packaged worker/dependency resolution before restoring any distribution workflow. A Node worker thread is not an OS sandbox. This source-only change does not certify dependency or application security.

The master editor source order is now LaTeX source, PDF extraction (renamed from Reviewed text for fit assessment), then PDF file. The first two sections share the existing responsive grid; the attachment section follows below. DOM and keyboard reading order match the visual order. Import, redaction, storage, Save, and attachment behavior are unchanged. This layout-only adjustment was not executed or rendered locally.

## Automated verification update — Dec 24, 2026

Executed in the local project workspace with Node `v24.18.0`:

- `cmd /c "npm run typecheck"` — passed.
- `cmd /c "npm test"` — passed: 141 tests passed, 1 skipped, 0 failed. This includes the new duplicate detection/cleanup suite.
- `cmd /c "npm run build"` — passed: typecheck, renderer Vite bundle, main bundle, preload bundle, and separate ESM PDF import worker bundle completed.
- `pdfjs-dist` `6.5.438` resolves from `node_modules/pdfjs-dist`. The working tree still has a pre-existing uncommitted `package-lock.json` modification from dependency resolution; it was preserved and not regenerated during this verification. A fresh dependency audit and review of lockfile provenance remain pending, so this does not claim dependency vulnerability clearance.

Still unverified by execution: interactive Electron UI behavior, native picker flows, PDF worker runtime/extraction against real files, duplicate-dialog keyboard/focus behavior, savepoint rollback through the live IPC transport, packaged Windows behavior, and network/log inspection during a manual session. Automated duplicate tests and static rendering do not replace those runtime checks.
