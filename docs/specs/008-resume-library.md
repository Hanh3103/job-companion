# SPEC-008 — Resume library and master resume editor

Status: Source implemented; local verification pending.

## Outcome

Make the sidebar Resume page a local library of reusable masters and application-attached tailored files. Use the supplied Resume library and Upload Master Resume HTML files as visual references, not executable application code. Keep Job Companion branding, local fonts, existing color tokens, and local SVG icons.

## Scope and screens

### Library

- Show active master resumes with title, focus/version note, actual file metadata, source availability, updated date, and usage count derived from saved application links. Source-only entries must not fabricate a filename or size.
- Show each application's current tailored upload with its real position, company, stage badge/color, size, and upload date. This is not a version history; replacing the application's file replaces this listing.
- Provide Add master, Edit, Copy to Master, and confirmed removal. Copy creates an independent master file and leaves the application's file, text draft, applied date, and tracking statuses unchanged.
- Archive linked masters instead of deleting them. Archived masters remain visible in a separate section, retain existing links, and cannot be newly selected. Allow restoring them. Delete an unused master only with confirmation; reject deletion if it acquired a link meanwhile.
- Removing a tailored upload requires confirmation and leaves the application, draft, recorded applied date, and manual tracking statuses unchanged. Removing or replacing a file must not silently remove a newer upload.
- Empty, loading, success, and recoverable error states are explicit. Refresh after a successful mutation, without treating refresh failure as a failed write.

### Add/Edit master

- Use the HTML's metadata header and split PDF / LaTeX workspace, with responsive stacking, visible labels, local icons, and colored source-availability badges.
- Store a required title (1–200 chars), optional focus/version note (200), raw LaTeX source (60,000), reviewed plain text (60,000), and notes (10,000). Focus is a per-resume note, not the future Profile target-role feature.
- Accept a PDF via a native file picker, up to 8 MiB. Stage bytes only in main-process memory until explicit Save. Existing or copied DOC/DOCX attachments remain supported unchanged; this screen's new upload control is PDF-only. Do not advertise drag-and-drop in this release.
- Support PDF only, LaTeX only, both, or reviewed-text-only entries to preserve SPEC-005's text workflow. Require at least a file, nonblank LaTeX, or nonblank reviewed text for new entries. Existing migrated notes-only entries may be opened and saved without fabricating content.
- LaTeX supports paste, edit, save, clear, and clipboard copy only. Never compile, execute, render as HTML, import .tex files, load packages, or fetch external resources. Report copy failure truthfully.
- Keep reviewed plain text separate from raw LaTeX and binary files. Saving source does not imply its plain text has been extracted or reviewed. Explain this beside the text editor.
- Clear operations are draft changes with confirmation for nonempty content. Explicit Save atomically persists metadata and any file replacement/removal. Cancel/Back, sidebar navigation, and window close protect unsaved edits; failed saves retain all entered values. Pending file stages expire and can be reselected after a failed save. A check-saved-copy action reconciles an unconfirmed save in place without losing later edits.
- Reject stale metadata revisions rather than silently overwriting a newer saved master. Save uses a caller-generated UUID so a retry cannot create duplicate masters after a lost response.

### Application integration

- Add an explicit master selector to application resume preparation, including SPEC-007 and other stages' draft panels. Do not automatically assign migrated masters to applications.
- Persist one optional master link per application. Clearing or changing it does not overwrite the tailored file or draft, change pipeline/manual statuses, or record an application.
- Fit matching and Copy from Resume use only the selected master's saved reviewed plain text and notes. No fallback to unrelated global base_cv text. Clear in-memory assessment/checklist results when selection changes; block changing selection while editing a draft or recording an applied date.
- Previously selected archived masters remain usable by that application until changed or cleared. New selections must use an active master.

```mermaid
flowchart LR
  Library[Resume library] --> Editor[Add/Edit master]
  Editor --> Sources[PDF / LaTeX / reviewed text]
  Sources --> Save[Explicit atomic save]
  Save --> Library
  Library --> Selection[Select master per application]
  Selection --> Match[Match reviewed text only]
  Tailored[Application tailored file] --> Copy[Copy to Master]
  Copy --> Library
```

## Data and migration

Schema version seven adds master_resumes, master_resume_files, and application_master_resumes. Masters have UUID identity, an incrementing revision, and a last-save operation identity for retry/reconciliation. Tailored uploads gain a fresh opaque UUID version on every replacement. Copies are idempotent per upload version, including after navigation or a lost response. Master files cascade only with their master. Application links cascade with application deletion, but master deletion is restricted by references.

Migration is atomic and preserves all existing application rows, events, drafts, progress, base_cv, and resume_files bytes. Import legacy base_cv text/notes as one master and the independent legacy global master file as another. Do not infer that their contents match. Keep their original timestamps and leave existing tailored files attached to applications. New databases have no fake resume entries. Reopening version seven must not import duplicates. Old global APIs/data remain for compatibility, but the library and fit workflow no longer use the global master slot.

Demo profile validation moves to version seven. Explicit demo reset clears the library and links transactionally within the isolated demo database only. No normal-profile reset, seed resumes, or data access is introduced.

## Trust boundary

Use strict Zod request validation, UUID-only references, trusted sender/frame checks, a frozen narrow preload API, and parameterized SQL. Renderer requests never supply filesystem paths or binary bytes. File metadata validation includes bounded regular-file reads and an exact PDF leading signature, not a claim of complete PDF validation. Recheck the sender after dialog and asynchronous I/O. Stage tokens are opaque UUIDs, bound to the originating webContents, bounded to one live staged file, expire after 15 minutes, and are released on discard/unmount, expiry, reload, or renderer destruction. File contents, raw sources, and private paths must not appear in errors or logs. No dependency, network destination, parser, compiler, or AI provider is added.

## Acceptance and verification

Source tests must cover strict payloads and bounds; save/reopen; atomic failed replacement; independent copy; actual usage counts; archive/restore and deletion restrictions; application cascade without losing masters; stale revisions/upload metadata; selection ownership; text/file separation in migration; idempotent reopen; and demo cleanup. Static component coverage checks labels, source-only states, real status colors, and absence of external assets.

Local verification must exercise both HTML-derived screens, keyboard/focus/dialog behavior, resizing, clipboard failures, file cancel/replacement, source clear/discard, failed-save retention, reload recovery, fit selection, and demo isolation. No dependencies, project code, tests, type checks, builds, app, or databases are run or opened during this source-only implementation. Record results honestly in docs/verification/spec-008.md.

## Out of scope

SPEC-006 PDF extraction/redaction, OCR, automatic LaTeX conversion, AI rewriting, compiled/exported PDFs, previewing documents, opening external links, file-version history, and Profile target roles. A saved PDF/LaTeX source alone is not ready for fit assessment. SPEC-005's reviewed-text editing and SPEC-007's manual statuses remain conceptually separate.

Selection and master-option reads are separate from draft loading. Reloading selection never resets the draft editor, and a library read error must not hide a healthy saved draft.

Recording a new applied date checks the current tailored-upload UUID inside the application/audit transaction. A conflict or uncertain file write reloads actual saved file metadata before enabling recording. Draft/master reads are fenced against late responses, including development Strict Mode. All unresolved save identities remain available for reconciliation if later edits and retries occur.
