# SPEC-010 — AI integration foundation and secure provider setup

Status: Proposed; not implemented. This spec authorizes planning only, not dependencies, network access, or implementation.

## Outcome

Prepare one shared, opt-in AI integration boundary for future Resume and Interview features. Match the supplied Settings — AI Models & Keys design with cloud-provider cards, local-runtime configuration, and at most one active model across features. A user can save approved configurations and encrypted cloud keys, enter or remove session-only local tokens, discover local models explicitly, and test an exact configuration. Existing tracking, resume editing, local keyword assessment, PDF handling, and interview preparation remain usable offline without configuration.

The current application has no provider integration or API-key storage. This foundation does not turn the local fit assessment into AI scoring or generate resumes, answers, or feedback.

## Decisions required before implementation

- Approve the initial cloud and/or loopback adapters and their supported models/protocols using current official documentation. Confirm authentication, request and response formats, data retention, regional availability, and pricing where applicable. The design permits several saved configurations but one active model; its sample providers/models do not select a default or approve an adapter, endpoint, or package version. The SDK recommendation below does not waive dependency or network approval.
- Review Vercel AI SDK Core and one initial direct cloud-provider adapter under the existing dependency/security policy, including exact versions, transitive dependencies, lockfile changes, and Electron compatibility. Provider/model selection and installation remain separate gates; add local-model adapters only after their own review.
- Approve exact cloud destinations and the loopback scheme/address/port/path policy for each local adapter, plus discovery/test bounds, timeout, input/output bounds, concurrency, and per-request usage controls. Keep renderer network denial unchanged. Do not silently choose the cheapest model or a fallback provider.
- Verify Electron async `safeStorage` support and OS-backed behavior on the reviewed Windows runtime, with fail-closed behavior when protection is unavailable. Reject Linux `basic_text` if Linux is supported. Define the encrypted cloud-key format, session-only local-token handling, and settings/migration/recovery before coding; never repurpose application or resume fields for credentials.

These are implementation gates, not reasons to block this proposed spec. AI product features need their own approved scope and consent wording.

## Scope

### Provider settings

Add a clearly labeled AI settings surface when this spec is implemented. It shows the selected provider and model, whether a key is configured, and the last explicit connection-test result. It must distinguish not configured, configured but untested, testing, connection verified, and failed or unavailable states.

Allow entering, replacing, and removing a key. Mask input by default and clear the input after a confirmed save, explicit discard/cancellation of the settings edit, or leaving the settings surface. Cancelling only a test leaves the unsaved masked editor draft intact. Never read a saved key back into the renderer. Show only nonsecret metadata after saving. Failed replacement preserves the previously usable saved credential and gives a safe retry path; a failed removal must not claim success.

Changing the provider or model, or successfully replacing the key, invalidates the previous test result. Bind test results to the active profile, provider, model, and credential revision; a late response must never verify a different configuration. Removing an active configuration or its required credential cancels or invalidates in-flight requests and clears the active choice without fallback, for cloud and local configurations alike. Removing an optional local token invalidates verification and pending requests without silently changing the selected model. Saving configuration does not itself call the provider. A successful test is not a guarantee of future availability, sufficient quota, or product-feature quality.

### Settings screen and design reference

Use the latest supplied **Settings — AI Models & Keys** HTML, including its updated encrypted-key presentation below, as a visual reference, not executable code or evidence that a provider works. Preserve Job Companion branding, local icons, existing navigation and tokens. Add **Settings** alongside the current destinations; do not add the reference's Applications or Work Situations screens as part of this spec. Keep the Settings title, **AI Models & Keys** badge, top-right **Save settings**, category navigation, and dismissible success/error feedback.

The **AI Models & Keys** category contains a full-width **Connected AI model** summary and active-model selector, followed by two equally sized desktop columns: **Cloud AI providers & API keys** and **Local models**. Use a 16 px gap, stack the configuration columns at 900 px and below, and wrap controls without page-level horizontal scrolling at 360 px. Use proper tablist/tab/tabpanel semantics with Arrow Left/Right, Home/End, roving focus, and visible keyboard focus. **General** is a clearly labeled future placeholder, not implemented workspace preferences, reminders, storage tools, or backup settings. Do not advertise those functions in the subtitle.

The mockup names Google Gemini, OpenAI, and Anthropic cloud providers, plus Ollama, LM Studio, llama.cpp server, and a local OpenAI-compatible runtime. These are proposed configuration cards/adapters, not approved SDKs, supported-version promises, or a selected provider. All model IDs, runtime suggestions, endpoint defaults, statuses, and key values in the HTML are illustrative. Do not copy sample credentials, preconfigured connections, fetched model lists, or automatic success messages into production or fixtures. Review supported models and protocols when implementing each adapter; show unsupported adapters as unavailable rather than working controls.

#### One active model, multiple saved configurations

Allow multiple saved cloud/local configurations but at most one active provider/runtime and model per profile across approved AI features. Default to **No active model**. The active selector identifies the provider/runtime and model, not just a provider card; saving or testing an inactive configuration never changes the active selection. Switching the active selection is a draft change until **Save settings** confirms it.

Each card's **Connect** action is a separately labeled, immediate request to activate an already-saved, unchanged configuration. It performs no test or inference and must not silently save other edits. If that card or the active selection has unsaved changes, require saving or discarding those changes first. The selector and Connect use the same validated main-owned activation operation; Connect commits only that activation, while the top Save settings commits the explicitly staged settings. Never run two models, route by feature, choose a fallback, or change provider based on availability.

Separate **Active**, **Configured, not tested**, **Testing**, **Test passed** with its actual time, and **Failed/unavailable** states. If the design keeps the title Connected AI model, its status must still say Active—not verified until a matching explicit test succeeds. A saved key, active choice, endpoint response, or model-list response alone is not evidence that inference works. Restore saved selections after restart without testing or claiming continuous reachability. Never label a local runtime offline-safe merely because it accepts a loopback connection.

Provider/model/endpoint/token changes invalidate matching verification. Bind tests and results to the profile, configuration ID and revision, model, endpoint, and credential revision. Switching models invalidates pending consent and cancels or invalidates in-flight feature requests; ignore stale responses without discarding already reviewed drafts. Removing an active configuration or its required credential clears the active choice and requires an explicit new choice, whether cloud or local. Removing an optional token invalidates verification without selecting another model. Do not reproduce the HTML's automatic switch to a cloud provider after removal.

#### Cloud provider cards

Show provider name, real configuration/test status, model selector, **+ Custom model ID…**, key-entry row, and explicit **Test connection** and Connect controls. Custom model IDs are bounded strings within an approved adapter, not a way to supply a provider URL, executable options, or arbitrary headers. Validate IDs in main and report unsupported or inaccessible models truthfully. Adding a model does not download, verify, activate, or send a request.

Mask newly typed keys by default. A visibility control may reveal only the new text currently being entered, with an accessible state and re-masking on blur or navigation. Never populate the key input with a saved secret or reveal a stored key. After save, show **Key saved** metadata with explicit Replace and confirmed **Delete key** actions. Explain that deletion is staged until Save settings and never display a saved secret. For cloud keys, **Stored locally** means encrypted with OS-backed protection, not plaintext or browser storage. Local-runtime tokens are memory only and must instead show a session-only label and re-entry requirement. Keep security-unavailable and failed-save states visible.

#### Updated encrypted-key presentation

The latest supplied Settings HTML replaces the earlier mockup for the cloud-key row's visual design. Treat its lock icons, labels, and interactions as a reference only: its JavaScript keeps key strings in renderer objects, marks them saved, and displays success without encryption, persistence, or real network tests. Do not copy those behaviors, remote scripts/fonts, sample credentials, branding, or simulated status flags into the app.

- After a confirmed protected cloud-key save, replace the editable key input with a non-editable, constant-length masked placeholder and lock/**Encrypted** metadata. The placeholder contains no saved-key characters and is not an input populated with a secret. Normal settings reads return only nonsecret configuration/status metadata. Remove the submitted draft from the editor after success, not merely hide an input while retaining its key in a provider object.
- The saved row offers **Replace**, **Test connection**, and **Delete key**. The updated mockup omits Delete key, but the preceding security requirement remains mandatory. Testing a saved key references its configuration ID and reads the key only in main; it must not require retrieving the key into React or asking the user to re-enter it.
- Replace opens an empty masked draft with new-input-only reveal and **Cancel**. Cancel discards only that replacement draft, restores the saved-key presentation, and leaves the previous credential unchanged. A successful Save commits the replacement; a failed Save retains the old credential and masked replacement draft. Never put the old key back into the editor.
- Show **Encrypted on this device** only when the corresponding protected-save state is known, not because a sample/default provider is selected or an input is nonempty. If protection or saving fails, show the specific safe unavailable/failed state. Encryption status, saved status, active selection, and connection-test results remain separate.
- Save feedback must describe only what actually committed. Do not use the mockup's blanket Settings encrypted and saved message to imply that all settings or local tokens were encrypted to disk. Show local-token memory-only/re-entry help beside its input and session status separately from encrypted cloud-key status.
- Keep the existing one-active-model, no-default/no-fallback, exact-localhost, staged-save, and General-placeholder rules. The mockup's preselected cloud model, automatic cloud fallback, Offline/Connected labels, and Work Situations references do not override those rules or expand scope. Inline custom-model Add/Cancel remains a bounded ID editor, not an endpoint or capability approval.

#### Local model configuration

Follow the reference form with **Local runtime**, **Model identifier**, **Endpoint base URL**, **Optional local token**, **Fetch models**, **Test endpoint**, and **Add local model**. Below it, show configured models with runtime, model ID, safe endpoint display, actual status, Connect, Edit, and confirmed Remove. **Add local model** stages a validated configuration; nothing is saved or connected until Save settings. Editing and removal are also staged and clearly labeled; a failed save preserves the last saved configuration and the user's drafts. On confirmed removal of the active record, clear the active choice instead of silently reconnecting elsewhere.

Fetch models is a separate explicit, bounded metadata request. It returns actual adapter-validated model IDs or a safe unsupported/unavailable error, not the HTML's hardcoded suggestions. Test endpoint is a fixed, nonpersonal inference/connection test for the exact runtime/model/endpoint. Successful discovery or transport reachability must not mark a model inference-tested. Neither action installs a runtime, starts a process, downloads/pulls a model, changes the active model, or sends resume/job/answer content. Show errors for a runtime that is not running or a model that is not available.

Before a test or discovery call, disclose its exact local destination and that the external runtime may log or forward requests. Request-local credentials and endpoint drafts may be used only for the explicitly approved operation, never saved as a side effect. Main releases its request-scoped secret references on completion, cancellation, or failure and never returns a secret in results; this is not a guarantee of forensic memory erasure. The renderer retains a newly typed, unsaved credential only in the isolated settings editor so Test does not silently discard a pending Save. Keep it masked except during the explicit new-input reveal; cancelling a test does not save or clear that editor draft. Clear the editor on explicit discard, navigation, or confirmed save.

Tests using draft credentials report Test passed for unsaved configuration, not Key saved or Active. Saving a new or replaced cloud key, or installing a new/replaced local token in main memory, clears the draft test result and shows Configured, not tested until the exact configuration is explicitly tested again. Local tokens are never persisted by this action. A failed save retains the previous cloud credential or session token and the unsaved masked editor input; an uncertain save requires reconciliation before retesting or replacing. Never silently substitute a prior credential for a draft or preserve a test result for different settings.

All endpoint parsing and requests occur in main through the chosen adapter. Accept local endpoint URLs only when the normalized hostname is exactly `localhost`; reject IP-literal URLs, aliases, subdomains, and other hostnames. Resolve/normalize localhost to loopback connection addresses, verify the actual destination remains loopback on every connection, and allow only approved schemes, ports, and adapter-specific API paths. The internal resolved loopback address is not permission to accept arbitrary IP-address URLs. Reject non-loopback, LAN, remote, metadata, link-local, or rebinding destinations; URL userinfo, query credentials, fragments, unsupported schemes, caller-controlled headers, and redirects outside policy are not allowed. Do not use environment proxies to forward loopback traffic. HTTP is permitted only for explicitly approved loopback adapters; HTTPS must retain certificate verification. Never weaken renderer network denial or allow arbitrary URL fetching under the local-model feature.

A loopback server is a separate process outside Electron's sandbox and can itself call external services. Describe it as a local endpoint, not a proven offline/privacy guarantee. Optional local tokens are secrets held only in main-process session memory after explicit submission, never persisted like cloud keys, and must be re-entered after restarting. Custom OpenAI-compatible here means a validated loopback adapter, not arbitrary remote compatibility. LAN/remote custom endpoints, runtime/model installation, and security-bypass instructions remain out of scope.

#### Save, cancel, and feedback

Save settings validates and persists staged nonsecret configurations, approved encrypted cloud-key replacements/removals, and the single active choice, and applies local-token changes only to main-process session memory, with a defined recoverable failure plan. It sends no network request. Confirmation applies only to the fields actually committed; do not show Saved for an incomplete or uncertain operation. Preserve previous working settings and editable drafts on definite failure, or expose reconciliation when the result is uncertain. Clear submitted secret inputs after a confirmed save. Unsaved changes participate in navigation/window-close guards; discarding removes staged secrets and changes without deleting saved credentials.

Test connection, Test endpoint, and Fetch models disclose their separate effects, support cancellation, reject duplicate operations, and use safe status messages. Disable conflicting save/activation/removal while a test uses a configuration, or invalidate that test deterministically before changing it. Feedback must distinguish a local settings save, active selection, model discovery, and verified test. No simulated success badges, raw provider errors, keys in banners, or promise that the active connection is continuously online.

### Secret storage

The main process owns cloud credential persistence and all credential use. Encrypt saved cloud keys with Electron's asynchronous `safeStorage` API on the reviewed Electron version. Require supported OS-backed protection and refuse persistent key storage when protection is unavailable or would fall back to plaintext. If Linux is supported, explicitly refuse saving when the selected backend is `basic_text`; API availability alone is not evidence of adequate protection. If the chosen async API cannot establish the required protection on a platform, fail closed rather than silently falling back to synchronous/plaintext storage or adding a keychain package. This does not expand the app's Windows support scope. Validate async API/backend behavior against the official [Electron safeStorage documentation](https://www.electronjs.org/docs/latest/api/safe-storage) for the exact runtime before implementation.

Persist only encrypted cloud-key material in the dedicated credential store, with nonsecret configuration references separate. Never return saved/decrypted keys to React or preload, and never put any secret in `localStorage`, `sessionStorage`, IndexedDB, application/resume records, URLs, logs, analytics, errors, fixtures, backups, or exports. The isolated settings input may temporarily hold newly entered text; it is not a saved-key reveal interface. Release main's request-scoped plaintext references on completion, cancellation, or failure without claiming forensic memory erasure.

Local-model tokens are **memory only**. After an explicit successful settings submission, main may retain a token for that profile/configuration in an app-session-only store, never on disk, even encrypted. Clear it on app shutdown/restart, profile switch, configuration deletion, or explicit removal; require re-entry after restart. Do not expose a read-back operation or restore a token from cloud storage. Show **Token available for this session** or **Re-enter token**, never Key saved/Stored locally for a local token. Saved local runtime/model/endpoint and active-choice metadata may survive restart, but a token-requiring configuration is not ready until the token is re-entered; do not test automatically or choose another model. Removing a required token clears the active choice under the existing removal rule; natural session expiry instead leaves any restored choice clearly not ready.

Send cloud keys only through the approved, officially maintained direct provider libraries, such as the reviewed official AI SDK provider adapter. Application code must not attach cloud keys to ad hoc HTTP calls, model discovery, local runtimes, community adapters, gateways, or arbitrary destinations. Apply the destination/redirect policy to the provider library's transport as well; using an official adapter is not a substitute for these controls.

The renderer holds newly entered credentials only in its isolated unsaved editor. Dedicated validated save/test/discovery IPC may submit them for the exact allowed operation; tests/discovery never implicitly persist a cloud key or install a token into the session store. Successful Save settings persists approved cloud-key changes and installs approved local-token changes in memory only, then clears submitted inputs. A failed save preserves prior cloud credentials, the prior session token, and the masked editor draft; uncertain results require reconciliation. No arbitrary credential lookup or generic keychain API is exposed.

Show **Delete key** for each saved cloud key, distinct from deleting its configuration. Confirm the intended removal and state clearly that it is staged until Save settings; show deletion pending rather than claiming the key is gone. On successful removal, delete the ciphertext/reference, clear verification, cancel or invalidate requests using it, and clear the active choice if that credential was required. A failed removal retains truthful status. Local tokens use **Remove token**, with the same explicit staged-save behavior but no persistent token record to delete. Document storage/removal without claiming protection against malware running as the same user, crash-memory access, or forensic erasure.

### Connection test

Only an explicit **Test connection** (cloud) or **Test endpoint** (local) sends a test request. **Fetch models** is a separate local metadata request, not a test or generation. Before a test, explain its exact destination, that a cloud request may consume quota or incur a charge, and that a local runtime may log or forward requests. Use a fixed, nonpersonal payload and the smallest supported bounded check suitable for the approved provider. Do not send saved resume text, job details, notes, interview answers, filenames, or attachments.

Disable duplicate tests while one is pending and provide cancellation. Handle missing or invalid credentials, rejected model access, rate limits, unavailable network, timeout, malformed responses, and provider failures with safe, distinct messages. Never display a raw response body or secret-bearing exception. No automatic startup test, background polling, silent retry, or provider failover is allowed.

### Shared request boundary for later features

The foundation implements settings, protected credential handling, fixed-payload connection/endpoint tests, and explicit loopback model discovery only. It documents the following contracts for later features but exposes no content-bearing renderer IPC or general generation operation. Only explicit tests and local discovery may reach their approved destinations until a separate AI feature spec is approved.

Define a narrow main-owned adapter and typed contracts for approved feature operations when that feature is authorized. Renderer callers supply validated feature identifiers and bounded selected text, not URLs, authorization headers, arbitrary SDK options, local file paths, or raw provider commands. Read the saved key only in main when the approved request needs it.

Before every future content-bearing request, show which saved content will be sent, the provider and model, and a charge/retention notice. Allow removing optional context and cancelling before transmission. Approval for a connection test or saving a key is not consent to send personal content. Treat changing the selected context or provider as invalidating any pending consent.

Use only explicitly selected reviewed text and approved application fields. Do not automatically send original PDFs, raw LaTeX, the full resume library, activity history, or interview notes. Best-effort PDF redaction is not permission to transmit text and is not anonymization. Each future feature must define its exact allowed fields, request bounds, and response schema.

Enforce configured limits, cancellation, timeout, and response validation in main. Do not silently retry billable content requests. Fence late responses so cancelled requests, application changes, changed credentials, or superseded edits cannot overwrite newer state. Generated output is untrusted plain text, never executable HTML, tools, SQL, shell commands, or application actions. It is a reviewable draft; only explicit acceptance and the existing save path can change saved work. Failure preserves the previous data and the user's draft.

## Architecture and network boundaries

Follow the existing [feature architecture](../feature-architecture.md) and [security requirements](../security.md). Separate the settings view/presenter, typed client, strict shared contracts, trusted main IPC handlers, credential storage, and provider adapter. Keep provider code and secret access out of React, preload implementation logic, and database repositories.

### Recommended integration approach

Use **Vercel AI SDK Core** as a thin integration layer in Electron's main process, behind the app-owned validated IPC and request boundary. Use direct provider adapters, not Vercel AI Gateway or a hosted backend. This is the recommended implementation direction, not authorization to install dependencies or enable network access.

Start with Core and **one explicitly approved direct cloud-provider adapter/model**. Add approved local-model adapters in a later increment while retaining the proposed cloud/local settings design; unavailable adapters must remain truthfully unavailable. Review the exact Core/provider package versions, transitive dependencies, lockfile changes, and Electron main-process bundling/runtime compatibility before approval. Do not add every provider package up front. No provider, model, or package version is selected here.

Keep OS-protected credentials, active-configuration selection, endpoint allowlists and loopback checks, exact-content preview/consent, limits, cancellation, safe errors, and explicit saving in app-owned main-process logic. The SDK is not the security or persistence boundary. Do not expose SDK objects, generic SDK options, or credentials through preload or React.

Set **`maxRetries: 0`** explicitly for SDK requests and prevent automatic retries in provider/transport wrappers as well. Preserve request-scoped timeout/cancellation and stale-response fencing. Use schema-shaped, bounded outputs for approved future features, followed by app validation and user review; a valid schema does not establish factual accuracy. Core adoption does not authorize generation IPC before the corresponding feature is approved.

Do not add AI SDK UI/chat hooks, agents, tool execution, Vercel hosting, or AI Gateway for this scope. Use the existing React forms and presenters. Local model discovery remains a separate, explicit, bounded adapter operation, not a reason to introduce generic network access or automatic inference.

See the official [provider selection](https://ai-sdk.dev/docs/getting-started/choosing-a-provider), [library structure](https://ai-sdk.dev/docs/getting-started/navigating-the-library), [request settings](https://ai-sdk.dev/docs/ai-sdk-core/settings), and [structured output](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data) documentation during version and compatibility review. Do not assume every local runtime supports the same protocol or structured-output capabilities.

```mermaid
flowchart LR
  Settings[Settings, explicit tests, and local model discovery] --> Client[Typed client]
  Feature[Future feature with selected-context consent] --> Client
  Client --> Preload[Narrow preload API]
  Preload --> Main[Trusted main handlers and request limits]
  Main --> Keys[Cloud keys: async safeStorage encryption]
  Main --> Tokens[Local tokens: main-session memory only]
  Main --> Exact[Explicit test or discovery: exact saved or draft configuration]
  Main --> Future[Future feature only: approved consented request]
  Future --> Active[At most one active model; no fallback]
  Exact --> Adapter[Approved adapter; explicit tests or discovery]
  Active --> SDK[AI SDK Core in main]
  SDK --> Adapter
  Adapter --> Provider[Approved HTTPS cloud destination or validated loopback runtime]
  Main --> Result[Validated safe result or error]
  Result --> Review[Renderer review; no automatic save]
```

Preserve sandboxing, context isolation, denied permissions, and blocked renderer navigation and network requests. For every privileged IPC operation, main must validate `event.senderFrame` against the registered trusted app window and its expected main frame before accessing secrets, settings, files, or network capabilities. Reject missing/destroyed frames, subframes, unrecognized windows/WebContents, and untrusted navigation; never trust a renderer-supplied window/frame ID or URL alone. Keep strict payload validation in addition to sender checks. Provider access is a narrowly approved main-process capability, not an exception for arbitrary renderer networking. Feature requests reference saved configuration IDs, never caller-supplied URLs. The dedicated settings operations alone may submit endpoint drafts to main for strict loopback validation; reject destinations and redirects outside the approved policy. Add no remote UI, webview, hosted backend, telemetry, or autonomous agent.

### Application-wide safeguards

These requirements apply across app-owned windows and features, not only AI settings.

- Keep `contextIsolation: true`, `nodeIntegration: false`, and renderer sandboxing enabled. Preserve narrow preload APIs and the trusted-window/main-frame IPC checks above; adding provider libraries must not grant Node.js or secret access to React.
- Maintain a strict Content Security Policy and load scripts/assets from the approved local application bundle. Do not load remote scripts, CDN dependencies, or remote UI, and do not relax CSP or renderer network denial to accommodate an SDK. Provider traffic stays in the validated main-process boundary.
- Never log cloud keys or local tokens, or include them in crash reports, diagnostic attachments, authorization headers captured by logging, or raw provider exceptions. Sanitize main and renderer error paths before display/reporting; do not add crash reporting as part of this spec or claim protection from arbitrary OS/process-memory inspection.
- Never commit real credentials to Git, examples, screenshots, fixtures, or verification evidence. Use fictional values only. Preserve the repository's existing [Gitleaks secret-scanning job](../../.github/workflows/security.yml), including history scanning and redacted output, and run the matching scan as part of authorized verification. A scanner result is not proof that no secret exists. Do not claim a scan ran or passed when it did not; this documentation update neither executes code nor manually dispatches CI.
- Clear newly entered credential fields after a confirmed save, explicit discard, or leaving settings. For Save, clear only after confirmed success: failed saves retain the masked draft under the recovery rules above, and cancelling a test alone must not silently lose it. Never refill a cleared field with a stored cloud key or a retained session token.
- Explain in key-setup help that users should create a separate provider key for Job Companion, use the least permissions the provider supports, and configure a provider-supported spending limit so they can control costs and revoke/rotate this app's key independently. Verify the chosen provider's available key/project/account controls during implementation; do not promise a per-key or hard spending cap when only account budgets or alerts exist. Saving a key does not create that limit, enforce a guaranteed monetary cap, or authorize billable requests.

Demo mode must remain offline and must not read or reuse normal-profile credentials. Do not seed real keys or perform live provider calls from Demo fixtures or automated tests. The implementation must explicitly define and verify profile isolation before enabling settings in any additional profile.

## Data and compatibility

Do not change existing application, activity, resume, Interview, or migration records merely to add configuration. Document the approved settings and credential format, atomic replacement/removal behavior, compatibility, and recovery separately before implementation. Any required database migration uses the next available schema version at that time, not a version reserved by this proposal.

For cloud use, the user pays the chosen provider directly using their own account; do not imply a local endpoint has cloud billing or that it cannot forward data. Do not invent prices, hard spending guarantees, or accurate monetary cost from token counts alone. Any displayed usage must distinguish provider-reported values from estimates, and unknown usage from zero. Broader usage dashboards and billing are outside this foundation.

## Acceptance and verification plan

No implementation or verification pass is claimed by this document. When implementation is authorized, use fictional data and mocked providers for automated coverage.

- Validate strict settings/test/request payloads, sender/frame checks, unknown fields, bounds, and rejected destinations. Confirm `contextIsolation: true`, `nodeIntegration: false`, sandboxing, strict CSP, local-only script loading, and renderer network denial remain intact across app windows.
- Verify no network call on startup, settings read/save/activation, cancellation before send, or ordinary offline workflows. Explicit tests use only the disclosed fixed payload. Local discovery returns actual bounded metadata and does not test inference, activate a model, or send personal context.
- Test async safeStorage success/failure, unavailable protection, and rejected Linux `basic_text` where applicable; never silently fall back. Test cloud-key save/replace/Delete key failures and ciphertext-only persistence. Verify session-only local tokens are never written to disk and are cleared on restart/profile switch/removal, with truthful re-entry/not-ready state and no fallback or automatic request. Confirm no credential read-back to React or browser storage, logs, errors, application records, backups, or exports.
- Test `event.senderFrame` rejection for missing/destroyed frames, subframes, unrecognized windows, and untrusted navigation for every privileged IPC operation. Verify cloud keys are used only by the approved official provider libraries and cannot be sent to local discovery, unrelated destinations, or redirects.
- Test cancellation, timeout, invalid credentials, rate limits, model access failures, malformed output, oversized input/output, and late responses after edits or profile/context changes. Confirm there is no silent retry or failover, including explicit `maxRetries: 0` and disabled wrapper retries. Review Electron main-process bundling compatibility without exposing SDK/provider code or credentials to the renderer.
- Future feature specs must add tests for content preview and consent boundaries, plain-text rendering, explicit acceptance, and preservation of saved data and unsaved edits on every failure path. These are not implemented generation features or foundation acceptance claims.
- Test one-active-model enforcement, staged selector versus immediate Connect, pending-edit guards, active removal without fallback, safe key/token replacement, custom IDs, invalidated test identities, and uncertain save reconciliation.
- Test exact localhost-hostname parsing, rejected IP-literal/alias/subdomain URLs, loopback resolution and actual destination validation, redirects, proxy bypass prevention, disallowed LAN/remote/link-local addresses, malicious discovery metadata, missing runtimes/models, unsupported adapters, and all cancellation/failure paths. No test may install or pull models or invoke a real external runtime automatically.
- Check the full-width summary, equal desktop configuration columns, stacked 360 px layout, category tabs/placeholder, accessible labels, keyboard navigation, focus restoration, new-input-only visibility toggle, and clear offline/error states manually on Windows. Review storage and network controls on the supported runtime.
- Verify the saved-key row uses a constant placeholder and nonsecret metadata only; Replace opens an empty draft, Cancel preserves the old key, Delete key remains available, and Test connection uses main-owned credentials. Failed encryption/save must never produce Encrypted/success status. Verify cloud/local save feedback and adjacent local-token re-entry help are truthful.
- Verify redacted/sanitized logs and crash-report/diagnostic paths exclude cloud keys and local tokens, including failed provider requests. Verify confirmed-save input clearing, no credential read-back, and truthful failed-save/test-cancellation behavior. Check dedicated-key/revocation guidance and only describe provider spending controls that have been verified. Record the existing CI Gitleaks scan result only when actually run under authorized verification.
- Any live smoke test requires separate explicit authorization, an approved nonpersonal payload, and a disclosed possibility of charges. Never use real keys in source or test fixtures. Record the exact revision and checks actually performed in a new verification report.

## Out of scope

AI resume rewriting, AI fit or hiring scores, generated STAR answers or interview feedback, OCR, file upload to providers, agents/tool execution, automatic application submission, employer contact, cloud sync, shared accounts or hosted key proxies, arbitrary remote/custom provider URLs, LAN endpoints, multi-model or automatic provider routing, automatic model selection/failover, runtime/model installation or downloads, background discovery/generation, implemented General/Work Situations features, and packaging restoration. Multiple saved approved configurations and validated loopback endpoints are in scope; they do not permit multiple active models or arbitrary network access.

Future feature specs may use this foundation after approval. [SPEC-005](005-base-cv-and-job-drafts.md) remains local keyword matching, [SPEC-006](006-master-resume-import-pdf-sanitized.md) remains local extraction, and [SPEC-009](009-interview-application-progress.md) remains manually authored preparation until separate AI feature work is approved.

[Proposed SPEC-011](011-ai-fit-assessment.md) defines AI fit assessment as a separate feature dependent on this foundation. Its content-bearing requests remain unavailable until that feature is approved and implemented.

The [proposed SPEC-009 Interview extension](009-interview-application-progress.md#proposed-extension-interview-progress-and-answer-tailoring) and [SPEC-012 Question Bank](012-question-bank.md) share a separate proposed answer-tailoring operation. Local question/answer management does not require AI; content-bearing requests require separate feature approval and consent.
