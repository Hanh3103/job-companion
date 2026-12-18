# Job Companion

Initial SPEC-001 implementation: offline application CRUD, status filtering, deadline ordering, required-language multi-select, validation, confirmation dialogs, and SQLite persistence. AI and CV processing are excluded.

## Verification status

Written without installing dependencies, compiling, launching Electron, running tests, or producing a package. This is an unverified implementation, not a release-ready build.

## Run locally on Windows

1. Install a current supported Node.js LTS release and npm.
2. Run `npm install`. Review and pin resolved dependency versions, then commit the generated package-lock.json before sharing.
3. Run `npm run typecheck` and `npm test`.
4. Run `npm start` to build and launch the desktop app.
5. For development, run `npm run dev` to watch renderer (`vite build --watch`), main, and preload/shared files (`esbuild --watch`). Renderer edits reload the Electron window in place (`--dev-reload`) without opening any localhost network server or weakening CSP/session restrictions; main, preload, or shared contract edits automatically restart the Electron process. (`--dev-reload` is ignored in packaged builds.)
6. Run `npm run package` for an unpacked Windows app under out/. This does not create or sign an installer.

Dependency tags use latest because no installation or compatibility resolution was performed. Pin versions after local verification; no lockfile has been fabricated. Electron must provide the built-in node:sqlite module. No external database binary, fonts, icons, or runtime CDN is required by the source.

## Architecture

React renderer -> restricted preload API -> validated IPC handlers -> SQLite repository. The first slice uses synchronous built-in SQLite in the main process for small local records. Renderer Node integration is disabled; isolation and sandboxing are enabled. The default session blocks network requests, permissions, new windows, and navigation.

The implementation follows the supplied Stitch visual direction with bundled CSS and Windows system fonts, not an exact pixel reproduction or a direct execution of the exported HTML.

## Data

applications.sqlite lives in Electron userData, normally `%APPDATA%/job-companion` on Windows. It is not encrypted. Deletion does not guarantee forensic erasure. Do not commit real CVs, keys, or databases.

Position/company limit: 200 characters; location: 300; HTTPS URL: 2048; requirements and job description: 30,000 each. Main-process validation rejects oversized values; nothing is silently truncated there. Input controls prevent additional typing at their limits. Dates retain YYYY-MM-DD calendar values. Language choices follow the supplied mockups; custom Other details are not implemented.

## Manual verification checklist

- Save only required fields; check Saved default.
- Save every field, including multiple languages, and restart to compare.
- Preserve Vietnamese text, line breaks, duplicates, and past deadlines.
- Verify date/URL/length errors and input retention.
- Verify filters, deadline ordering, ties, and undated records.
- Verify discard confirmation when selecting another record, changing filters, or canceling.
- Closing with unsaved edits triggers an Electron native keep-editing/discard-and-close prompt; verify that both choices work on Windows.
- Confirm/cancel deletion and restart.
- Exercise real storage failures; verify retained edits and retry.
- Check keyboard focus, dialogs, resizing, and offline operation.
- Review packaged IPC/CSP protections and executable-looking text.

Tests are supplied for validation but have not run. Repository integration, UI, security, packaging, and recovery tests remain for local verification. Backup/restore, installer signing, exhaustive language selection, and any schema migration beyond initial version 1 are not implemented.

## Documentation

Read [product](docs/product.md), [architecture](docs/architecture.md), [security](docs/security.md), and [SPEC-001](docs/specs/001-track-application.md). Exported documents are snapshots. The older brief defers PDF parsing while later Linear CV issues bring it into scope; reconcile that before CV work. Search, external link opening, AI, CV upload, and accounts are intentionally absent from this slice.
