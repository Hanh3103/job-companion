# SPEC-005 — Resume and per-application CV drafts (offline)

Status: Implemented in source; local verification pending. Profile target roles are out of scope.

## Current implementation

The sidebar Resume page is the [SPEC-008 library](008-resume-library.md). It stores named masters with reviewed text and notes. The original SPEC-005 editor used one profile-wide `base_cv` slot; historical migration preserves nonblank legacy text or notes as a separate imported master, and schema version eleven removes the retired `base_cv` table and profile-wide API/UI. Existing per-application draft storage is unchanged, and applications are not automatically linked to a master.

## Outcome

Allow job seekers to save reviewed resume text locally and select a master for an application, including a newly added Backlog application. Fit assessment uses local keyword matching, and each application can keep its own CV draft. Neither action uses an AI provider or a network connection.

## Scope

### Resume

- Use the **Resume** destination in the main sidebar alongside **Dashboard** and **Pipeline**.
- Save reviewed text (up to 60,000 characters) and optional notes (up to 10,000 characters) on a named master. Both preserve Vietnamese diacritics and line breaks. The library editor keeps unsaved inputs on failure and guards navigation and window close.

### Application workflow

- In application details, select a saved master through the resume preparation or CV draft controls. Use **Manage resume library** to create or edit a master if needed. A file or raw LaTeX alone is not enough for fit assessment or copying text.
- With a selected master that has saved reviewed text, run **Fit assessment** or create a **Tailor CV** draft prefilled from that text. Editing an existing draft keeps its saved content until the user changes it.
- **Local fit assessment** compares normalized terms from the application’s `position`, `positionRequirement`, and `jobDescription` against the selected master’s saved reviewed text. It reports a local keyword match percentage and matched and missing terms, without AI. Master notes do not affect the score.

### Per-application CV draft

- Each application may have one editable CV draft (`title`, `targetRole`, `language`, `content`, `notes`), with `content` required (1–60,000 chars).
- **Copy from Resume** fills the editor’s content from the selected master’s saved reviewed text. It does not copy master notes or overwrite saved draft data before **Save draft**.
- Support deleting the CV draft with confirmation. Deleting an application cascades and removes its CV draft atomically via SQLite foreign keys.

## Data and security

- The original [schema version three](../database-migrations.md) added `base_cv` and `cv_drafts` atomically while preserving existing rows. The library and current fit workflow use named masters; [schema version eleven](../database-migrations.md#version-eleven-remove-the-legacy-base_cv-slot) drops the retired `base_cv` table after historical import while keeping `cv_drafts`. A draft’s `targetRole` is per application and is not a Profile target-role list.
- Strict `zod` schemas validate CV draft IPC inputs in the main process (`registerTrustedHandler` + `isTrustedSender`).
- Draft storage is accessed through the frozen `window.cv` preload bridge and typed `cvClient`. Master selection uses the separate Resume library bridge.
- The original SPEC-005 slice added no dependencies, network destinations, AI providers, or file parsers.

## Out of scope

File import was outside the original SPEC-005 slice. [SPEC-006](006-master-resume-import-pdf-sanitized.md) defines the separate, local PDF text import, and [SPEC-008](008-resume-library.md) defines attachments. DOC/DOCX parsing, Profile target roles, AI provider/API key configuration, automated AI CV rewriting, and formatted document export remain out of scope.
