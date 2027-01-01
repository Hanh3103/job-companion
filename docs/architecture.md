# Architecture and technical decisions

## Current implementation

Job Companion runs locally with Electron, React, TypeScript, Vite, esbuild, Zod, and Electron’s built-in `node:sqlite`. Electron owns privileged operations and opens `applications.sqlite` in the active profile. The renderer uses typed preload APIs and trusted, validated IPC handlers; it does not receive generic filesystem, shell, or database access. The [feature architecture](feature-architecture.md) describes current entry points and module boundaries.

The active database schema is version 11. It combines application records and activity, Resume library data, Interview preparation, and Journal data; version eleven removes the retired legacy `base_cv` table after earlier import rules run. [Migration guidance](database-migrations.md) covers historical upgrade paths and recovery. [Demo mode](demo-mode.md) uses a separately marked profile and the same schema. The app does not implement a backup or restore feature.

The Resume library stores original attachments separately from reviewed text. Local PDF import returns a reviewable draft from a bounded worker; only the saved reviewed text is available to explicit, consented AI tailoring and fit assessment. Opening a PDF is a separate operation that hands the original temporary copy to the OS viewer. See the [security boundary and limits](security.md#current-pdf-trust-boundaries).

AI provider configuration, model calls, and credentials stay in the main process; there is no hosted backend, synchronization, or external job-link opener. [Packaging is paused](../SECURITY.md), with no packaging command or Forge dependency in the manifest.

## Historical architecture proposal

The following planning snapshot preserves the original decisions and open questions. Its diagrams, data models, proposed dependencies, AI/key flow, external browser flow, and packaging plan are not descriptions of the implemented runtime.

## Status and decisions

Proposed architecture, pending validation against developer familiarity and an early packaged Windows build. Confirmed requirements are Windows desktop, separate local installations, and bring-your-own AI keys. Do not treat framework or package versions as approved yet.

## Proposed stack

Electron, React, TypeScript, SQLite, and Electron Forge. Recommend AI SDK Core with one direct provider adapter for later AI features. Provider/model, database library, migration library, and exact dependency versions remain open. No hosted backend, vector database, autonomous runtime agent, or synchronization is proposed for this pilot. Coding agents build the app; that does not require autonomous agents inside the app.

The UI calls a narrow typed preload interface. The main process validates requests and owns persistence, files, secret handling, and AI requests. Never expose arbitrary SQL, filesystem access, shell access, or provider keys to the renderer.

Database adapters expose domain operations, not raw queries. Provider adapters separate request construction from persistence. Saved responses are replaced only after successful generation and user acceptance. Tracking remains usable offline. API shapes below are conceptual, not finalized library choices.

## Component flow

```mermaid
flowchart TD
  UI[React renderer] --> PRE[Restricted preload API]
  PRE --> MAIN[Main process: validation and services]
  MAIN --> DB[(SQLite)]
  MAIN --> FILES[Local CV files and backups]
  MAIN --> KEYS[OS-protected user key]
  MAIN -->|Consent and selected context only| PROVIDER[AI SDK Core and one provider]
  MAIN -->|Validated user action| BROWSER[Default browser]
```

## Data model

* Application: ID, position, company, location text/category, work mode, discovery source, submission route, URL/instructions, applied date, deadline, company type, employment type, status, original description, timestamps.
* CompanyProfile: company, portal URL, login email/username, optional password-manager entry name. No passwords.
* TargetRole: original-language title; optional application association.
* Resume: editable base text and optional copied original-file reference.
* Draft: application, kind, content, source CV reference or snapshot/version sufficient to identify input.
* Question/Answer: prompt/category and saved STAR sections, optionally linked to an application.
* Settings: nonsecret preferences; key reference only, never plaintext key in the database.
  Use stable IDs, versioned migrations, and explicit deletion behavior. Preserve Unicode. Store calendar dates independently of timezone conversions.

## SPEC-001 interface

Conceptual operations: listApplications(filter), createApplication(input), updateApplication(id,input), deleteApplication(id). Validate payloads and sender in the main process. Return typed success or safe errors without paths, SQL, or record contents. UI validation supplements, not replaces, main-process validation.

## AI and files

Obtain explicit consent for selected CV and job context. Treat all external text as untrusted data. Keys stay in the main process and OS-backed storage; fail safely if secure storage is unavailable. Exclude keys from backup. Do not claim the local database is encrypted. Generated text cannot execute tools or submit applications. Provider changes must preserve existing saved work.

## Build order

Shell and early package → manual tracker → profiles and CV input → shared AI service → tailoring and STAR → release verification → stretch work. No duration assumptions are implied.

## Validation references

Check current official documentation and supported versions before implementation: [Electron security](<https://www.electronjs.org/docs/latest/tutorial/security>), [safeStorage](<https://www.electronjs.org/docs/latest/api/safe-storage>), [SQLite uses](<https://www.sqlite.org/whentouse.html>), [Electron packaging](<https://www.electronjs.org/docs/latest/tutorial/tutorial-packaging>), [AI SDK](<https://ai-sdk.dev/docs/introduction>).

Shared security contract: [Security requirements and threat model](security.md)

---
Copied from [Linear source](https://linear.app/hanhng/document/architecture-and-technical-decisions-0a316ed5ed4b) on 2026-12-16. This is a snapshot, not an automatic synchronization.
