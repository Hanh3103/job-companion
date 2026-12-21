# SPEC-005 — Resume and per-application CV drafts (offline)

Status: Implemented in source; local verification pending (target roles moved to Profile spec).

## SPEC-008 integration

The sidebar Resume page is now the library defined by SPEC-008. The legacy global text/notes are preserved as an independent imported master. Draft storage remains unchanged, but fit and Copy from Resume now use the application-selected master's reviewed text. No automatic master link is inferred.

## Outcome

Allow job seekers to store their resume (base CV) text locally, and continue from any application (including newly added `Wishlist` roles) by running a local fit assessment or tailoring a per-application CV draft—without network calls, AI provider keys, or external file parsing.

## Scope

### Resume (base CV)

- Provide a **Resume** destination in the main sidebar alongside **Dashboard** and **Pipeline**.
- Store one local resume profile containing:
  - `content`: multiline resume text (up to 60,000 chars, preserving Vietnamese diacritics and line breaks).
  - `notes`: optional personal notes (up to 10,000 chars).
- Preserve unsaved edits in the form on validation or storage failure, and guard navigation/close when the resume form has unsaved changes.

### Guided Wishlist / Application workflow

- On the Application Details screen (including right after adding a new `Wishlist` application):
  - **No resume yet**: Prompt the user to add a resume first and provide a **Go to Resume** navigation action before tailoring or scoring.
  - **Resume available**: Confirm the active resume and ask what the user wants to do next: **Fit assessment** (calculate local keyword match score) or **Tailor CV** (create or edit the per-application CV draft pre-filled from the resume).
- **Local fit assessment**: Compares normalized terms from the application's `position`, `positionRequirement`, and `jobDescription` against the resume's `content`, reporting a transparent percentage match, matched terms, and missing terms without external AI calls.

### Per-application CV draft

- Each application may have one editable CV draft (`title`, `targetRole`, `language`, `content`, `notes`), with `content` required (1–60,000 chars).
- When creating or editing a draft, offer a **Copy from Resume** action that populates the editor from the saved resume without overwriting saved data until the user clicks **Save draft**.
- Support deleting the CV draft with confirmation. Deleting an application cascades and removes its CV draft atomically via SQLite foreign keys.

## Data and security

- [Schema version three](../../src/main/infrastructure/database/openDatabase.ts) adds `base_cv` and `cv_drafts` tables atomically while preserving all existing version-1 and version-2 tables and rows. (Resume data stored in `base_cv` is resume text/notes only; target roles are managed separately in a future Profile spec.)
- Strict `zod` schemas validate all IPC inputs in the main process (`registerTrustedHandler` + `isTrustedSender`).
- The renderer accesses CV storage only through the frozen `window.cv` preload bridge and typed `cvClient`.
- No dependencies, network destinations, AI providers, or file-system parsers are added.

## Out of scope

PDF/DOCX upload and parsing, AI provider/API key configuration, automated AI CV rewriting, and formatted document export remain future work.
