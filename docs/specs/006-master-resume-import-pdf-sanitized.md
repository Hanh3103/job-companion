# SPEC-006 — Import master resume from PDF (PII-scrubbed, offline) and LaTeX via copy-paste

Status: Source implemented; dependency audit and local runtime verification pending.

## SPEC-008 integration

This feature populates the chosen master's reviewed-text editor under SPEC-008, not the legacy global base_cv slot. PDF attachment bytes and raw LaTeX remain separate from the imported reviewed-text draft. Import never persists the selected PDF or extracted text; explicit review and Save remain required. PDF attachments are independently managed by SPEC-008.

## Outcome

Allow users to place a master resume into the app with reduced personal data exposure for future workflows (and, separately, manage **target roles** in a Profile area in a future spec, not inside the Resume text flow):

- **Target roles (planned, separate spec):** store multilingual target role titles outside Resume (e.g. Profile). This spec does not define that storage; it only notes the separation so Resume import/sanitization stays focused on resume body text/notes.

- **LaTeX (`.tex`)**: supported by **manual copy-paste only** (no in-app file import of LaTeX source). Users choose what to paste into the Resume editor.
- **PDF**: in-app import that **extracts text locally and removes/redacts common PII before showing it** in the Resume editor. The user reviews and edits the sanitized text, then saves it explicitly (same unsaved-change and validation behavior as SPEC-005; Resume stores content/notes only—**no target roles** in Resume).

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
- Enforce existing Resume content limits (for example 60,000 characters). If sanitized output exceeds the limit, show a clear error and do **not** auto-save; the user must edit down. Do not silently truncate.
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
- Treat all file-derived text as untrusted input (no execution). Existing behavior: Resume content is stored locally as defined by SPEC-005; schema changes are **not** required by this spec unless implementation proves necessary (to be called out in the implementation plan).

## Out of scope

- In-app import or parsing of LaTeX files (`.tex`) — copy-paste only by product decision in this spec.
- OCR for scanned PDFs, reconstruction of complex layouts/tables/columns with fidelity guarantees.
- DOCX, image, or other non-PDF file imports (except LaTeX remains copy-paste only).
- AI summarization, rewriting, tailoring, or any upload of resume data to AI providers.
- Perfect PII detection for every locale and format; advanced NER is future work unless explicitly approved.
- Storing the original uploaded PDF file permanently as part of the Resume record unless a future spec defines it.

## Open decisions (to resolve before or during implementation)

1. Exact v1 heuristic/regex set and placeholder strings per PII class (documented in code/comments and reviewed).
2. Default handling of profile/personal URLs (recommend redacting by default for the “no PII to AI” goal; users may restore links manually after review).
3. Chosen PDF text-extraction approach and behavior for encrypted/password-protected PDFs (reject with clear message).
4. Final UI disclosure copy and whether to show a non-sensitive summary (e.g. counts of redaction types applied) without revealing raw PII.

## Verification notes (when implemented)

- Manual checks: PDF with emails/phones/links/addresses yields sanitized output with placeholders and no raw PII in the editor result shown; scanned PDF shows clear “no/selectable text” or low-text warning as designed; oversized sanitized output is blocked with a clear message; unsaved-changes guard still works; no network traffic from this feature.

## Implementation decisions, Dec 24, 2026

- Use exactly pdfjs-dist 6.5.438, reviewed against the official v6.5.438 source and Apache-2.0 license. This is not a vulnerability-audit clearance. Preserve package and third-party notices when distributing.
- Main owns the native picker and bounded file read. PDF.js runs in a main-process-owned Node worker thread for responsiveness, bounded heap, and termination. A worker thread is not an OS sandbox. No renderer filesystem access, remote server, viewer, document actions, OCR, AI, or LaTeX file import is added.
- Pass bytes only; deny supplemental PDF resource reads through a custom data factory, turn off worker fetching and Wasm/image-decoder paths, and resolve the matching installed PDF.js worker locally. No obsolete evaluation flag is assumed to protect the reviewed 6.5 API.
- Reject encrypted PDFs both on password requests and non-null EncryptFilterName metadata; fail closed when the reviewed metadata signal is missing. No passwords are requested or retried.
- Bound files to 8 MiB, documents to 50 pages, raw text work to 250,000 characters, and sanitized output to 60,000 characters. File-read wait and parser execution each have a 15-second deadline. Timeouts never return partial text. An OS file operation may finish later; only one underlying read may remain outstanding, and its handle is closed in finally. Mapped/network-mounted filesystem behavior remains a local verification concern.
- Apply NFKC and invisible-character normalization, then labeled email, URL/domain, high-confidence address, explicit ID/SSN, and phone-run redaction. Contact details split into contiguous PDF glyph runs are joined before scrubbing. Counts are returned without raw matches. Heuristics intentionally favor privacy over preserving ambiguous numeric contact runs; names and locale/obfuscation variants can remain. User review is mandatory.
- Confirm before replacing nonempty reviewed text. Return only schema-validated sanitized draft text/counts/warnings to the originating editor operation. Cancel, errors, reload, or stale editor identity keep current values unchanged. Only an explicit existing Save persists the master.
- No schema change is needed. See [verification evidence](../verification/spec-006.md) for unexecuted checks and dependency-lock completion.
