# SPEC-006 — Import master resume from PDF (PII-scrubbed, offline) and LaTeX via copy-paste

Status: Proposed (not implemented).

## SPEC-008 integration

When implementing this proposed extraction feature, populate the chosen master's reviewed-text editor under SPEC-008, not the legacy global base_cv slot. Keep PDF bytes and raw LaTeX separate from reviewed text, and require explicit review and Save. SPEC-008 does not implement extraction.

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
