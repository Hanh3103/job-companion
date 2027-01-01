# Feature-based Model–View–Presenter architecture

The application separates React views and UI state from privileged Electron operations and persistence. Application tracking, activity, Dashboard, Resume, and Interview preparation share this boundary without sharing one feature’s UI state.

## Request flow

```mermaid
flowchart LR
  View[React views] --> Presenter[Feature presenter]
  Presenter --> Client[Typed client]
  Client --> Bridge[Sandboxed preload bridge]
  Bridge --> Handlers[Validated main IPC handlers]
  Handlers --> Domain[Service or feature operation]
  Domain --> Storage[Repository or feature storage]
  Storage --> DB[(Local SQLite)]
```

Views render controls, labels, errors, and results. Presenters own drafts, selection, in-flight state, and navigation guards. Typed clients communicate with the narrow preload methods. Main handlers validate the requesting window, main frame, local renderer URL, and payload. Main-side services or focused feature functions apply business rules and coordinate parameterized persistence. Results return through the same boundary; failed saves keep edits available to retry.

## Composition and current features

| Area | Current implementation |
| --- | --- |
| Electron startup | [`src/main/index.ts`](../src/main/index.ts) selects the profile, opens SQLite, wires handlers, and creates the window. Session and IPC guard helpers live under `src/main/infrastructure/`. |
| Renderer shell | [`src/renderer/App.tsx`](../src/renderer/App.tsx) composes the app. `renderer/features/applications/views/ApplicationsPage.tsx` routes Dashboard, Pipeline, Resume library, application details, and create/edit. Shared UI and layout are under `src/renderer/components/`; global tokens are in `src/renderer/tokens.css`. |
| Applications and activity | Renderer `applications` owns Pipeline query state, views, and write/navigation coordination. `activity` owns per-application editing; `dashboard` reads activity snapshots and derives its display. Main `applications` and `activity` share one SQLite connection; application changes and their audit writes commit together. |
| Resume | Renderer and main keep the existing `cv` folder names. This feature owns text drafts, Resume-stage progress, library masters and application selections, tailored uploads, duplicate review, staged PDF choices, extraction, and external PDF opening. Text-draft service/repository and focused file/library modules share the active SQLite connection. AI tailoring and fit assessment run through main-process services using explicit preview/consent; fit assessment uses the selected master's saved reviewed text and tailoring uses the explicit tailoring snapshot. Neither uses the attached file or retries automatically. |
| Interview | Renderer and main `interview` modules own round progress, round-specific preparation notes, built-in/personal questions, and local STAR answers. Scheduled interview records and events still belong to activity. Selecting a preparation round does not by itself change an application’s stage or schedule. |
| Demo mode | Main `demo` modules select and verify an isolated profile before use, then seed or reset that profile through existing services and a transaction. There is no renderer reset API. |

Typical feature files live under `src/renderer/features/<feature>/{models,presenters,views}` with the typed client in the feature directory. Main implementations are under `src/main/features/<feature>`, and shared schemas, types, and channel constants are under `src/shared/contracts/`. Add only the layers a feature needs. Keep Electron types and Node-only dependencies out of code consumed by React.

## Preload surface

[`src/preload/index.ts`](../src/preload/index.ts) exposes frozen, named APIs and a read-only Demo flag. These names reflect code compatibility and are not necessarily UI labels.

| Renderer global | Purpose |
| --- | --- |
| `applications` | List, create, update, and remove application records. |
| `activity` | Dashboard and per-application snapshots; add or edit interviews; add, edit, or remove personal entries. |
| `cv` | Per-application text drafts. The retired profile-wide base-text operations were removed in schema version 11; the Resume library and application master selection use a separate API. |
| `resumeLibrary` | List and manage masters, selection links, and tailored copies/removals; record an applied date through the current tailored-upload identity. |
| `resumeAi` | Tailor resume text or run AI fit assessment from a consented request snapshot; cancel the active request. |
| `resumeFiles`, `resumeProgress` | Choose/read approved local file metadata and load/save per-application Resume progress. |
| `resumeImport`, `libraryPdfFiles`, `resumeDuplicates` | Choose a PDF for text extraction, manage staged PDF choices and approved opens, and review/remove confirmed unused duplicate masters. Extraction is distinct from upload and Open PDF. |
| `interviewPrep` | Load/save round progress, preparation notes, and practice answers; manage personal questions. |
| `isDemoMode` | Read-only boolean set at startup, not an IPC operation. |

No bridge exposes a generic IPC invocation, a renderer-chosen filesystem path, arbitrary SQL, or a shell command. Narrow file operations accept typed requests and use native file selection or stored identities. See [security](security.md) for the PDF worker and OS viewer boundaries.

## Persistence and screen state

- `applications.sqlite` stays under Electron’s active `userData` profile. The current schema is version 13; upgrades run historical migrations and preserve existing data, including importing legacy resume text before the legacy table is dropped. See [database migrations](database-migrations.md).
- Pipeline holds a saved-record snapshot and an in-session query: Board/List, position/company/location search, status/work mode/location category/language filters, and sort. Pure renderer models derive visible records without mutating the snapshot. The same guarded update supports drag-and-drop and the labeled Move control; the presenter keeps the prior saved result until a write succeeds.
- The applications presenter coordinates Dashboard, Pipeline, detail, and form navigation. Activity and Resume/Interview workspaces manage their own edits and report busy/dirty state to the parent. The close-window guard and navigation use that state to protect unsaved input. Dashboard has its own read snapshot and refresh clock.
- Resume PDF bytes and reviewed text are separate. Selection links, master revisions, and tailored upload versions keep operations tied to saved identities. Interview slot times retain their UTC instant and wall-time fields; follow-up due dates stay date-only. See [migration details](database-migrations.md#saved-interview-times).

## Adding a feature

Use an approved [spec](specs/README.md), reuse shared controls and [design tokens](../design/DESIGN.md), and add narrow contracts rather than widening an existing bridge. Keep concerns in their feature and compose them at the entry points. Treat planned AI, accounts, sync, and packaging as separate from current functionality. Historical implementation and verification records, including the early Pipeline and activity refactors, are in [verification](verification/). They do not establish current runtime behavior or release readiness.
