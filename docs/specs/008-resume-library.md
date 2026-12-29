# SPEC-008 — Resume library and master resume editor

Status: Source implemented; local verification pending.

## Outcome

Make the sidebar Resume page a local library of reusable masters and application-attached tailored files. Use the supplied Resume library and Upload Master Resume HTML files as visual references, not executable application code. Keep Job Companion branding, local fonts, existing color tokens, and local SVG icons.

## Scope and screens

### Library

- Show active master resumes with title, focus/version note, actual file metadata, source availability, updated date, and usage count derived from saved application links. Source-only entries must not fabricate a filename or size.
- Show each application's current tailored upload with its real position, company, stage badge/color, size, and upload date. This is not a version history; replacing the application's file replaces this listing.
- Provide **Detect duplicates** in the library header for read-only master duplicate detection (exact PDF content or normalized reviewed text, including archived masters) and confirmed deletion of unused non-retained duplicates. [SPEC-006](006-master-resume-import-pdf-sanitized.md) covers grouping, blocking deletion of any linked non-retained master, warnings, and transactional cleanup.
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
- Fit matching uses only the selected master’s saved reviewed plain text. **Copy from Resume** fills only the draft’s content from that text; it does not copy master notes. Neither action falls back to legacy global resume text, which was removed in schema version eleven. Clear in-memory assessment/checklist results when selection changes; block changing selection while editing a draft or recording an applied date.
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

The Resume library’s original branch introduced `master_resumes`, `master_resume_files`, and `application_master_resumes` as its version-seven schema. Masters have UUID identity, an incrementing revision, and a last-save operation identity for retry and reconciliation. Tailored uploads gain a fresh opaque UUID version on every replacement. Copies are idempotent per upload version, including after navigation or a lost response. Master files cascade only with their master. Application links cascade with application deletion, but master deletion is restricted by references.

Current main reconciles the library and Interview histories in [schema version eight](../database-migrations.md#version-eight-merged-resume-library-and-interview-schemas), then applies later migrations through current schema version 11. When the library schema is absent, migration imports nonblank legacy `base_cv` text or notes as one master and an independent legacy global master file as another, if present. It preserves their original timestamps without inferring a match, and leaves existing tailored files attached to applications. A complete library is kept without repeating imports or changing existing upload versions. [Schema version eleven](../database-migrations.md#version-eleven-remove-the-legacy-base_cv-slot) then drops the retired `base_cv` table and removes its profile-wide API/UI; `cv_drafts` and per-application draft editing remain unchanged. New databases have no seeded resume entries and no `base_cv` table.

The demo guard requires the current schema, version eleven. Explicit demo reset clears the library and links along with Interview data in one transaction in the isolated demo database; the retired `base_cv` table no longer exists. The guard may compare normal and demo database file metadata to verify that they are distinct. Demo operations do not open the normal database in SQLite, read its contents, or reset it. Demo seeding does not add resumes.

## Trust boundary

Use strict Zod request validation, UUID-only references, trusted sender/frame checks, a frozen narrow preload API, and parameterized SQL. Renderer requests never supply filesystem paths or binary bytes. File metadata validation includes bounded regular-file reads and an exact PDF leading signature, not a claim of complete PDF validation. Recheck the sender after dialog and asynchronous I/O. Stage tokens are opaque UUIDs, bound to the originating webContents, bounded to two live staged files (the editor attachment and one candidate), expire after 15 minutes, and are released on discard/unmount, expiry, reload, or renderer destruction. File contents, raw sources, and private paths must not appear in errors or logs. No dependency, network destination, parser, compiler, or AI provider is added.

## Acceptance and verification

Source tests must cover strict payloads and bounds; save/reopen; atomic failed replacement; independent copy; actual usage counts; archive/restore and deletion restrictions; application cascade without losing masters; stale revisions/upload metadata; selection ownership; text/file separation in migration; idempotent reopen; and demo cleanup. Static component coverage checks labels, source-only states, real status colors, and absence of external assets.

Local verification must exercise both HTML-derived screens, keyboard/focus/dialog behavior, resizing, clipboard failures, file cancel/replacement, source clear/discard, failed-save retention, reload recovery, fit selection, and demo isolation. No dependencies, project code, tests, type checks, builds, app, or databases are run or opened during this source-only implementation. Record results honestly in docs/verification/spec-008.md.

## Out of scope

PDF extraction/redaction is separate from attachment management and is implemented in the master editor by [SPEC-006](006-master-resume-import-pdf-sanitized.md). OCR, automatic LaTeX conversion, AI rewriting, compiled/exported PDFs, embedded document previews, opening external links, file-version history, and Profile target roles are out of scope. The explicit **Open PDF** action described below uses the OS viewer, not an embedded preview. A saved PDF/LaTeX source alone is not ready for fit assessment. SPEC-005’s reviewed-text editing and SPEC-007’s manual statuses remain conceptually separate.

Selection and master-option reads are separate from draft loading. Reloading selection never resets the draft editor, and a library read error must not hide a healthy saved draft.

Recording a new applied date checks the current tailored-upload UUID inside the application/audit transaction. A conflict or uncertain file write reloads actual saved file metadata before enabling recording. Draft/master reads are fenced against late responses, including development Strict Mode. All unresolved save identities remain available for reconciliation if later edits and retries occur.

## PDF reopening and whole-library duplicate choices

Both PDF upload entry points, master editing and application-tailored uploads, check all active and archived master PDFs and all current tailored uploads. The hidden compatibility `resume_files` master row is not a second visible library entry. Filename comparison uses NFKC normalization, trimming, and case folding, paired with exact byte length. This deliberately conservative metadata match is not a content hash or proof of identical bytes. Existing intentional duplicates from Copy to Master remain independent; there is no global uniqueness migration or automatic consolidation.

When matches exist, show every matching owner, its kind, archived state, filename, and exact byte size. The user can cancel, enter a new safe basename ending in `.pdf`, or explicitly choose an existing saved file to replace. Renaming changes only incoming library metadata, not the original disk file, resume title, or application. Recheck collisions within the eventual database transaction, not only after choosing a file. If a chosen name also collides, keep the dialog open with refreshed choices.

For the current master, Replace on Save approves a staged file and preserves existing draft content until explicit Save. Approval binds the owner revision and complete matching-owner snapshot; changes before Save reject safely and permit choosing again after a definite failed save. A candidate never discards a previous editor stage until accepted. Unconfirmed saves must be reconciled before choosing another PDF.

For a different saved entry, Replace saved file now is immediate and explicitly described as independent of later editor Save/Cancel. It replaces only that selected owner's bytes and timestamp, rotates its master revision or tailored upload UUID, and preserves its stored filename, size, text, notes, archive state, title, application links, application dates, drafts, and statuses. It does not attach the file to the open master editor or merge resumes. Replacing the current application's tailored upload is immediate, matching its existing upload workflow. A stage selected for a tailored application cannot be consumed by the master-save endpoint or committed to a different application/version.

All staged files are sender-bound and expire after 15 minutes, including wall-clock checks before use. Reload, renderer loss, and window destruction invalidate stages. Cancel releases only the candidate. Immediate mutation receipts retain the exact operation/request identity for bounded session retry without writing twice; committed stages release their bytes and cannot be renamed, opened as staged files, or reused as a different operation. Receipts are session-only, not a durable file history. Immediate master-file replacement invalidates the old last-save receipt so it cannot falsely confirm earlier PDF bytes. Copy to Master retains its separate existing idempotence behavior.

Open PDF is available on master and tailored PDF rows, saved or staged editor PDFs, and application resume cards. It accepts only validated owner identities with revision/version or an opaque sender-owned staged token. Main reads bounded PDF bytes, validates the filename extension and leading signature, writes a randomly named `.pdf` copy beneath a dedicated profile-specific viewer directory, and asks the OS default PDF viewer to open that copy. No arbitrary path, PDF bytes, shell arguments, new renderer permissions, webview, dependency, or CSP exception is exposed.

Opening is an explicit user action. This is the unchanged, unsanitized original, not SPEC-006's reviewed/redacted text. The external viewer is outside Electron's sandbox and may have its own editing/network behavior. Temporary copies are not immediately unlinked on launch; they remain readable until app exit cleanup where possible. POSIX directory/file modes are 0700/0600; Windows ACLs and viewer file locks require local verification, and no encryption or forensic deletion is claimed. Up to 32 successful open copies are retained per app session. On a later PDF open, cleanup considers only old generated session directories with a validated process marker and a process confirmed absent, never a live or unknown owner. Crashes, PID reuse, or locks can defer cleanup. File launch/setup failures are safe, fixed errors and can be retried. No schema change or new dependency is needed.

```mermaid
flowchart TD
  Pick[Choose PDF] --> Match{Same normalized filename and exact byte size?}
  Match -->|No| Attach[Attach master draft or save tailored upload]
  Match -->|Yes| Choice[Choose owner, rename, or cancel]
  Choice -->|Rename| Match
  Choice -->|Current master| Stage[Replace only after explicit Save]
  Choice -->|Other saved entry or tailored upload| Replace[Replace selected file now, with version guard]
  Choice -->|Cancel| Keep[Keep previous editor attachment and saved files]
  Attach --> Open[Open PDF through private temporary copy and OS viewer]
  Stage --> Open
  Replace --> Open
```
