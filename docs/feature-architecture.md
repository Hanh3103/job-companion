# Feature-based Model–View–Presenter architecture

The offline application tracker (SPEC-001 through SPEC-003) is organized by feature, with explicit boundaries between presentation, UI state, privileged operations, and persistence. Dashboard and activity compose with the existing application workflow.

## Request flow

```mermaid
flowchart LR
  View[React views] --> Presenter[Applications presenter]
  Presenter --> Client[Typed application client]
  Client --> Bridge[Sandboxed preload bridge]
  Bridge --> Handlers[Validated main IPC handlers]
  Handlers --> Service[Application service]
  Service --> Contract[Repository interface]
  Contract --> SQLite[SQLite repository]
  SQLite --> Database[(Local SQLite database)]
```

Results return through the same boundaries. The presenter changes screen state in response to completed operations. Success is shown after persistence returns successfully; failed operations retain the form values.

## Current structure

```text
src/
  renderer/
    App.tsx                         # Composition only
    main.tsx                        # React startup
    components/
      layout/AppSidebar.tsx
      ui/Modal.tsx
      ui/TextField.tsx
      ui/SelectField.tsx
    features/applications/
      applicationClient.ts
      applicationActions.ts
      models/applicationPipeline.ts
      presenters/
        useApplicationsPresenter.ts
      views/
        ApplicationsPage.tsx
        PipelineToolbar.tsx
        ApplicationBoard.tsx
        ApplicationCard.tsx
        ApplicationList.tsx
        ApplicationDetails.tsx
        applications.css
        ApplicationForm.tsx
        UnsavedChangesDialog.tsx
        DeleteApplicationDialog.tsx
  preload/
    index.ts                        # Expose the narrow bridge
    applicationBridge.ts
  main/
    index.ts                        # Composition and application lifecycle
    createApplicationWindow.ts      # Window and navigation policy
    infrastructure/
      database/openDatabase.ts      # Connection and existing schema initialization
      security/configureSession.ts  # Permission and network policy
    features/applications/
      applicationHandlers.ts
      applicationService.ts
      applicationRepository.ts      # Interface
      sqliteApplicationRepository.ts
  shared/contracts/
    application.ts                  # Schemas, records, request/result types
    applicationChannels.ts          # IPC names safe to import from preload
```

## Responsibilities

| Part | Owns | Does not own |
| --- | --- | --- |
| Views | Markup, labels, accessibility, controlled inputs, rendering feedback | Loading, persistence, SQL, or raw IPC |
| Presenter | Drafts, selection, filters, loading/error states, save/delete coordination, unsaved-change guards | Electron privileges, SQL, or database paths |
| Typed client | The frontend adapter to the application bridge | Screen state or business rules |
| Preload | Four application operations and seven narrow activity operations | Generic IPC, SQL, filesystem, or shell APIs |
| IPC handlers | Trusted sender checks before parsing, strict payload validation, safe result mapping | JSX, form state, or database queries |
| Service | Domain validation, identity/timestamps, filtering/ordering, not-found semantics | Electron window state or SQL |
| Repository interface | Persistence operations needed by the service | Concrete storage dependencies |
| SQLite repository | Parameterized SQL and row mapping | UI workflow, status filtering, or success messages |
| Infrastructure | Connection/schema initialization and session policy | Screen state or application business workflow |

The Model is the domain record and schema together with the service and repository contract. The Presenter is a React hook because screen state participates in React rendering. No class-based presentation framework is needed. The service receives its repository and optional identity/time sources through constructor injection; the presenter accepts an injectable typed client.

One responsibility per file does not mean one function per file. Closely related private helpers stay with the responsibility they support. Reusable controls are shared; application-specific views and behavior stay inside the application feature.

## Existing contracts and data

- window.applications retains list/create/update/remove. window.activity adds dashboard and per-application reads, interview create/update, and entry create/update/remove.
- The database is still applications.sqlite beneath Electron's app.getPath('userData').
- The existing applications table and JSON representation remain unchanged. SPEC-003 upgrades version-one databases to version two without backfilling history.
- New databases initialize schema version two. See [database migrations](database-migrations.md) for backup and recovery.
- Empty optional fields, Unicode input, UUID identity, creation/update timestamps, deadline ordering, and strict input validation are retained.
- Form drafts stay in memory until saving succeeds. Cancel, selection changes, adding another application, and filter changes retain the unsaved-change confirmation flow.
- Shared CSS tokens and form styles are retained. SPEC-002 adds feature-scoped sidebar, pipeline, and detail layout rules; it does not introduce a second design system.

## Security boundaries

Shared renderer contracts contain no Node-only APIs. The preload imports application types only and runtime channel constants separately, so schema libraries and application services are not pulled into the sandboxed preload.

Main-process handlers validate the calling window, frame, and local renderer URL before parsing payloads. Services validate domain input independently of renderer checks. SQLite statements remain parameterized. Storage errors are mapped to safe messages rather than exposing SQL, paths, or input data.

The refactor retains context isolation, sandboxing, disabled Node integration, denied permissions, blocked remote network requests, and blocked navigation, new windows, and webviews. Application links remain inert input text, not an instruction to open a browser.

## SPEC-002 screen state and stage changes

The applications presenter owns pipeline/detail/form navigation, the in-session Board/List choice, and the status filter. Views render the corresponding screen and manage DOM focus; they do not read the bridge. Pure model functions select and group records without mutating the input list.

Card stage changes use applicationActions.updateApplicationStatus, which strips metadata and validates the full input before calling the existing typed update API. The presenter keeps the saved record until a successful response, then replaces it with the returned canonical record. A synchronous in-flight ref blocks overlapping writes and is read by the close-window guard.

[SPEC-002](specs/002-application-pipeline-and-detail.md) added no database or IPC capability. [SPEC-003](specs/003-dashboard-and-application-activity.md) adds separate activity and dashboard feature folders, activity contracts/channels/client/bridge/handlers/service/repository, and shared trusted-handler/error infrastructure. Both services receive the same SQLite connection through their repositories. Application and activity audit writes commit atomically.

The applications presenter coordinates Dashboard/Pipeline/detail/form navigation. Activity owns its editor and exposes only dirty/busy guard state to the parent. Dashboard owns its read snapshot and refresh clock. Activity views reuse shared controls, including DateTimeField, while retaining feature-scoped styles.

## Adding another feature later

Add a feature folder only when implementing an approved spec. Give it its own views, presenter, and client on the renderer side, and handlers/service/repository components on the main side when those responsibilities are needed. Compose it from the application entry points without adding its workflow to the application tracker's presenter.

Reuse the shared UI controls, design tokens, and safe result conventions. Add narrow contracts and explicit preload operations instead of widening the bridge into a generic executor. Prefer composition and small interfaces; do not introduce inheritance hierarchies or speculative abstractions.

CV handling, AI providers, fit assessment, mock-interview preparation, accounts, sync, and packaging remain separate work.

## Verification status

Source tests cover input validation, service behavior with an in-memory repository double, and compatibility with the existing version-one SQLite representation. The existing test entry imports these suites, so no package or lockfile change is needed.

No dependencies were installed, no coding environment was started, and no type check, build, test, or runtime verification was executed as part of this refactor. Local verification remains necessary, including CRUD, unsaved-change confirmations, loading/storage failures, keyboard/dialog behavior, and responsive layout.

## Related guidance

- [Architecture overview](architecture.md)
- [Code conventions](code-conventions.md)
- [Security contract](security.md)
- [SPEC-001](specs/001-track-application.md)
- [Shared design system](../design/DESIGN.md)

## SPEC-003 source verification

The structure listing above retains the application feature detail. New renderer features are activity/{models,presenters,views} and dashboard/{models,presenters,views}; main/features/activity owns its repository contract, SQLite adapter, service, and handlers. preload/activityBridge.ts and shared/contracts/activity*.ts add the narrow activity boundary. shared/time/interviewTime.ts handles wall-time resolution without new dependencies.

Regression source covers schema version two, atomic audit/cascade failures, ownership, restart persistence, timezone policy, and truthful dashboard models. None of the tests, type checks, builds, or runtime flows have been run. See [SPEC-003 evidence](verification/spec-003.md).
