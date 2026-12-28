# SPEC-006 — Import master resume from PDF (PII-scrubbed, offline) and LaTeX via copy-paste

Status: Implemented in source; dependency audit and local runtime verification pending. See the [dated automated verification record](../verification/spec-006.md#automated-verification-update--dec-24-2026).

## SPEC-008 integration

This feature populates the chosen master's reviewed-text editor under SPEC-008, not the legacy global base_cv slot. PDF attachment bytes and raw LaTeX remain separate from the imported reviewed-text draft. Import never persists the selected PDF or extracted text; explicit review and Save remain required. PDF attachments are independently managed by SPEC-008.

## Outcome

Allow users to place a master resume into the app with reduced personal data exposure for future workflows (and, separately, manage **target roles** in a Profile area in a future spec, not inside the Resume text flow):

- **Target roles (planned, separate spec):** store multilingual target role titles outside Resume (e.g. Profile). This spec does not define that storage; it only notes the separation so Resume import/sanitization stays focused on resume body text/notes.

- **LaTeX (`.tex`)**: supported by **manual copy-paste only** (no in-app file import of LaTeX source). Users choose what to paste into the Resume editor.
- **PDF**: in-app import that **extracts text locally and removes/redacts common PII before showing it** in the master editor. Import updates only the reviewed-text draft. The user reviews and edits the sanitized text, then saves it explicitly. The import does not change notes, raw LaTeX, or file attachments, and it does not manage Profile target roles.

This feature performs **no network calls**, uses **no AI providers or keys**, and does not send resume/PDF-derived text to any external service.

## Scope

### LaTeX — copy-paste only (by design)

- The Resume UI states clearly: for LaTeX resumes, copy the resume text you want to keep and paste it into the editor (do **not** upload a `.tex` file through this app).
- No file picker, IPC channel, or main-process handler is added in this spec to import `.tex` files. Introducing in-app LaTeX file import later requires a separate decision consistent with this PII/copy-paste stance.

### PDF import (app-extracted, PII-scrubbed)

- Provide an **“Import from PDF…”** action in the Resume flow. The user selects a PDF via the operating system dialog.
- File access and extraction run in the **main process** only, after trusted-sender and validated request checks consistent with existing preload/IPC patterns. The renderer must not gain arbitrary filesystem access.
- Extraction is **local and best-effort** for PDFs that contain selectable text. No network requests are made.
- Before any extracted text is shown in the editable Resume `content`, the app applies an **in-app PII redaction/sanitization step**. The text shown to the user is the **sanitized output** only (the “PII-scrubbed import output”).
- **Minimum v1 redaction targets** (explicit and reviewable): email addresses, phone numbers, URLs commonly treated as personal/profile links (for example LinkedIn, GitHub, personal sites) by default, street/physical address patterns when confidently detected, and other clearly identifiable ID-like strings only when detection is unambiguous. Prefer placeholders such as `[REDACTED EMAIL]`, `[REDACTED PHONE]`, `[REDACTED URL]`, `[REDACTED ADDRESS]` (or equivalent clear labels) over silent deletion when it preserves readability; never silently keep detected PII.
- Show a **disclosure** in the UI at or before import (example intent): “Imported PDF text is processed locally to remove common personal details (emails, phone numbers, profile/personal links, and addresses when detected). Review and edit the result before saving.” Also warn that layout/columns may be imperfect and that **scanned or image-only PDFs may yield little or no text** (no OCR in v1).
- Sanitized text populates the Resume editor as **draft UI state** only; the user must click **Save** to persist, following SPEC-005 unsaved-change guards.
- Reject sanitized output over 60,000 characters with a clear error. No partial output is inserted, truncated, or saved; existing editor text stays unchanged. Use a smaller PDF or manually paste a shorter reviewed version.
- Encrypted or password-protected PDFs: reject with a clear message (no bypass in v1).

### Privacy and AI-safety rules (core)

- The **only** text inserted into the editable Resume content from the PDF import pipeline is the PII-scrubbed import output described above.
- No part of this feature sends Resume text or extracted PDF text to any network destination.
- Future AI features must use explicit consent and data minimization; this spec does **not** introduce AI. Any AI use of Resume content must be governed by separate approved specs and security review.
- Do not log raw extracted PDF text or raw PII in application logs or error reports.

## Data and security

- **Main process** is responsible for file selection handling (as applicable), reading the chosen PDF, text extraction, and PII redaction. The renderer receives sanitized text and status/messages only.
- Use strict `zod` (or equivalent project validation) for IPC inputs/outputs and **trusted sender** checks consistent with the current architecture. No new generic “read any file path” API.
- No new dependencies may be added without approval. If a PDF text-extraction library is added, it must be offline-capable, appropriate for Electron/Windows, license-reviewed, and documented in implementation notes/review. Avoid introducing network-capable behavior.
- Treat all file-derived text as untrusted input (no execution). Save the reviewed draft through the [Resume library](008-resume-library.md). PDF text import does not require a schema change.

## Out of scope

- In-app import or parsing of LaTeX files (`.tex`) — copy-paste only by product decision in this spec.
- OCR for scanned PDFs, reconstruction of complex layouts/tables/columns with fidelity guarantees.
- DOCX, image, or other non-PDF file imports (except LaTeX remains copy-paste only).
- AI summarization, rewriting, tailoring, or any upload of resume data to AI providers.
- Perfect PII detection for every locale and format; advanced NER is future work unless explicitly approved.
- Permanently storing the input PDF is outside this import flow. [SPEC-008](008-resume-library.md) defines a separate attachment action that can store a PDF unchanged.

## Original design questions

1. Exact v1 heuristic/regex set and placeholder strings per PII class (documented in code/comments and reviewed).
2. Default handling of profile/personal URLs (recommend redacting by default for the “no PII to AI” goal; users may restore links manually after review).
3. Chosen PDF text-extraction approach and behavior for encrypted/password-protected PDFs (reject with clear message).
4. Final UI disclosure copy and whether to show a non-sensitive summary (e.g. counts of redaction types applied) without revealing raw PII.

## Manual verification still required

- Verify that a fictional PDF with emails, phones, links, and addresses produces sanitized output with placeholders; scanned or image-only PDFs show a no-text error or low-text warning; an oversized import leaves the existing draft unchanged without partial output; the unsaved-change guard still works; and the import does not initiate network traffic. Redaction is best-effort and the result still requires review.

## Implementation decisions, Dec 24, 2026

- Use exactly pdfjs-dist 6.5.438, reviewed against the official v6.5.438 source and Apache-2.0 license. This is not a vulnerability-audit clearance. Preserve package and third-party notices when distributing.
- Main owns the native picker and bounded file read. PDF.js runs in a main-process-owned Node worker thread for responsiveness, bounded heap, and termination. A worker thread is not an OS sandbox. No renderer filesystem access, remote server, viewer, document actions, OCR, AI, or LaTeX file import is added.
- Pass bytes only; deny supplemental PDF resource reads through a custom data factory, turn off worker fetching and Wasm/image-decoder paths, and resolve the matching installed PDF.js worker locally. No obsolete evaluation flag is assumed to protect the reviewed 6.5 API.
- Reject encrypted PDFs both on password requests and non-null EncryptFilterName metadata; fail closed when the reviewed metadata signal is missing. No passwords are requested or retried.
- Bound files to 8 MiB, documents to 50 pages, raw text work to 250,000 characters, and sanitized output to 60,000 characters. File-read wait and parser execution each have a 15-second deadline. Timeouts never return partial text. An OS file operation may finish later; only one underlying read may remain outstanding, and its handle is closed in finally. Mapped/network-mounted filesystem behavior remains a local verification concern.
- Apply NFKC and invisible-character normalization, then labeled email, URL/domain, high-confidence address, explicit ID/SSN, and phone-run redaction. Contact details split into contiguous PDF glyph runs are joined before scrubbing. Counts are returned without raw matches. Heuristics intentionally favor privacy over preserving ambiguous numeric contact runs; names and locale/obfuscation variants can remain. User review is mandatory.
- Confirm before replacing nonempty reviewed text. Return only schema-validated sanitized draft text/counts/warnings to the originating editor operation. Cancel, errors, reload, or stale editor identity keep current values unchanged. Only an explicit existing Save persists the master.
- No schema change is needed. See [verification evidence](../verification/spec-006.md) for the dated automated results and remaining checks.

## Master-resume duplicate detection and cleanup (Dec 24, 2026)

### Behavior

The Resume library header provides **Detect duplicates** beside **Refresh library** and **Add master resume**. Detection is read-only, includes active and archived masters, and runs entirely in the main process. No schema migration is added for v1.

- **PDF evidence:** a master with a `.pdf` attachment participates when its stored `master_resume_files.content` is nonempty. The main process computes SHA-256 of the exact stored bytes transiently with `node:crypto` and compares hashes in memory only.
- **Reviewed-text evidence:** reviewed `text` is normalized in the main process with Unicode NFKC, `\r\n`/`\r` to `\n` normalization, trim, and collapse of whitespace runs to one space. Normalized text shorter than 40 Unicode code points, including blank text, is ignored. Eligible normalized text is compared by transient SHA-256 in memory.
- **No metadata proof:** titles, filenames alone, or matching filename plus byte size never create a duplicate group. Metadata matching remains only the existing upload-collision warning in SPEC-008.
- **Connected groups:** masters joined through either PDF or reviewed-text evidence are emitted as one group, with labels showing which evidence applies. Groups list each master's title, active/archived state, updated date, PDF metadata when present, reviewed-text and LaTeX availability, and actual usage count from `application_master_resumes`.

The modal flow is staged and requires explicit review at each step:

1. Results list duplicate groups and let the user confirm one or more groups.
2. For each confirmed group, the user chooses exactly one retained master.
3. A final confirmation lists the retained master and every duplicate to be deleted, with warnings. Only after this confirmation does deletion execute.

### Cleanup policy and safety

- Only **unused non-retained duplicates** (`usageCount === 0` in rendered results and no current `application_master_resumes` row at deletion time) are deleted. Retained masters are never updated: title, focus, reviewed text, notes, LaTeX, PDF bytes, archive state, revision, and application links stay unchanged.
- A non-retained duplicate used by any application is blocked in the UI and rechecked in main. The user must select the in-use master as the group's retained master (if all other non-retained duplicates are unused) or remove application links first. There is no automatic link reassignment, archiving, merging, or metadata consolidation.
- The final confirmation warns when the retained master is archived (it stays archived and no links move to it) and when a duplicate being deleted has reviewed text, notes, or LaTeX that the retained master lacks or has different trimmed content for. Warnings do not block deletion. The confirmation lists the affected PDFs and gives a general stored-copy deletion notice. It does not identify which deleted PDF has different bytes from, or no counterpart on, the retained master. Text-only or mixed-evidence groups can include different PDF files. See the [duplicate-review limitation](../verification/duplicate-resume-checkbox.md#unresolved-review-finding).
- Cleanup runs inside a SQLite savepoint. Inside the transaction main re-runs duplicate detection and requires the submitted member IDs and revisions to match a current duplicate group exactly, then verifies every non-retained member has no `application_master_resumes` link before deleting any row. Stale revisions, changed grouping, newly added members, or a newly linked duplicate reject the request and roll back all deletions (including their cascaded `master_resume_files` rows).
- If deletion fails or is rejected, the renderer shows the error, refreshes the library, and re-runs detection. If refreshing detection itself fails, the stale review is cleared and the dialog requires retrying detection before another deletion attempt. After a committed deletion, the renderer refreshes the library and reports the deleted count.

### IPC, privacy, and decisions

- New channels `resume-duplicates:scan` and `resume-duplicates:delete-unused` use strict Zod schemas, UUID master IDs, positive-integer revisions, trusted sender/frame checks through the existing handler wrapper, and a frozen narrow preload bridge. No renderer-supplied paths or binary data are accepted.
- Scan output contains only metadata needed by the results and warnings. It never includes stored PDF bytes, file system paths, hashes, raw reviewed text, notes, or LaTeX. Per-group opaque equality class integers (`textClass`, `notesClass`, `latexClass`) are local to one duplicate group and allow the renderer to show content-loss warnings without receiving source content or a cross-group fingerprint.
- No new dependency, network destination, background worker, logging of resume contents, or database migration is introduced. SHA-256 uses the built-in `node:crypto`; all file access remains bounded to stored database content already owned by main.

### Verification

Authored tests cover contract rejection (paths, unknown fields, duplicate members, overlapping groups, invalid retained IDs), reviewed-text normalization and minimum length, PDF/text grouping, metadata-only and short-text non-grouping, transient-only hashing with no content/hash leakage in output, connected-group merging, unused-only deletion, retention preservation, in-use blocking and retained-selection resolution, stale revision/group rejection, rollback of earlier deletions and cascaded PDF rows, warning calculations, dialog step content, and the library header button. See [verification evidence](../verification/spec-006.md) for actual command results and remaining manual/runtime checks.
