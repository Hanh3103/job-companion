# SPEC-010 — AI integration foundation and secure provider setup

Status: Proposed; not implemented. This spec authorizes planning only, not dependencies, network access, or implementation.

## Outcome

Prepare one shared, opt-in AI integration boundary for future Resume and Interview features. A user can configure an approved provider and model, securely save or remove their own API key, and explicitly test the connection. Existing tracking, resume editing, local keyword assessment, PDF handling, and interview preparation remain usable offline without configuration.

The current application has no provider integration or API-key storage. This foundation does not turn the local fit assessment into AI scoring or generate resumes, answers, or feedback.

## Decisions required before implementation

- Select one direct provider and supported model, using current official documentation. Confirm authentication, request and response formats, data retention, regional availability, and pricing. No provider, model, endpoint, SDK, or version is selected by this spec.
- Choose whether an SDK is necessary or the main process can use a small direct adapter. Review any dependency and lockfile change under the existing security policy before adding it.
- Approve the exact provider destinations, timeout, input/output bounds, concurrency limit, and per-request usage controls. Keep renderer network denial unchanged. Do not silently choose the cheapest model or a fallback provider.
- Confirm the supported Windows credential-storage mechanism and behavior when secure storage is unavailable. Define any new settings or storage format and migration before coding; never repurpose application or resume fields for credentials.

These are implementation gates, not reasons to block this proposed spec. AI product features need their own approved scope and consent wording.

## Scope

### Provider settings

Add a clearly labeled AI settings surface when this spec is implemented. It shows the selected provider and model, whether a key is configured, and the last explicit connection-test result. It must distinguish not configured, configured but untested, testing, connection verified, and failed or unavailable states.

Allow entering, replacing, and removing a key. Mask input by default and clear the input after a confirmed save, cancellation, or leaving the settings surface. Never read a saved key back into the renderer. Show only nonsecret metadata after saving. Failed replacement preserves the previously usable saved credential and gives a safe retry path; a failed removal must not claim success.

Changing the provider or model, or successfully replacing the key, invalidates the previous test result. Bind test results to the active profile, provider, model, and credential revision; a late response must never verify a different configuration. Removing a key cancels or invalidates in-flight requests and clears readiness. Saving configuration does not itself call the provider. A successful test is not a guarantee of future availability, sufficient quota, or product-feature quality.

### Secret storage

The main process owns credential persistence and use. Use supported OS-backed protection and refuse persistent key storage if that protection is unavailable or would fall back to plaintext. Explain the problem without displaying secrets. Do not add a plaintext fallback or a temporary alternative storage mode silently.

The renderer necessarily receives a newly typed key only for the settings submission. Send it through a dedicated validated IPC operation; do not retain it in shared UI state or return it from any read operation. No arbitrary credential lookup or generic keychain API is exposed.

Keep key material outside application/resume records, renderer storage, URLs, logs, analytics, error reports, fixtures, exports, and backups. Store only the nonsecret metadata needed to identify configuration separately. Redact authorization headers and sanitize provider errors before crossing IPC. Document the storage location and removal behavior without claiming protection against malware running as the same user or forensic erasure.

### Connection test

Only **Test connection** sends a test request. Before it runs, explain that the request goes to the chosen provider and may consume provider quota or incur a charge. Use a fixed, nonpersonal payload and the smallest supported bounded check suitable for the approved provider. Do not send saved resume text, job details, notes, interview answers, filenames, or attachments.

Disable duplicate tests while one is pending and provide cancellation. Handle missing or invalid credentials, rejected model access, rate limits, unavailable network, timeout, malformed responses, and provider failures with safe, distinct messages. Never display a raw response body or secret-bearing exception. No automatic startup test, background polling, silent retry, or provider failover is allowed.

### Shared request boundary for later features

The foundation implements settings, protected credential handling, and the fixed-payload connection test only. It documents the following contracts for later features but exposes no content-bearing renderer IPC or general generation operation. Only the explicit connection test may reach the provider until a separate AI feature spec is approved.

Define a narrow main-owned adapter and typed contracts for approved feature operations when that feature is authorized. Renderer callers supply validated feature identifiers and bounded selected text, not URLs, authorization headers, arbitrary SDK options, local file paths, or raw provider commands. Read the saved key only in main when the approved request needs it.

Before every future content-bearing request, show which saved content will be sent, the provider and model, and a charge/retention notice. Allow removing optional context and cancelling before transmission. Approval for a connection test or saving a key is not consent to send personal content. Treat changing the selected context or provider as invalidating any pending consent.

Use only explicitly selected reviewed text and approved application fields. Do not automatically send original PDFs, raw LaTeX, the full resume library, activity history, or interview notes. Best-effort PDF redaction is not permission to transmit text and is not anonymization. Each future feature must define its exact allowed fields, request bounds, and response schema.

Enforce configured limits, cancellation, timeout, and response validation in main. Do not silently retry billable content requests. Fence late responses so cancelled requests, application changes, changed credentials, or superseded edits cannot overwrite newer state. Generated output is untrusted plain text, never executable HTML, tools, SQL, shell commands, or application actions. It is a reviewable draft; only explicit acceptance and the existing save path can change saved work. Failure preserves the previous data and the user's draft.

## Architecture and network boundaries

Follow the existing [feature architecture](../feature-architecture.md) and [security requirements](../security.md). Separate the settings view/presenter, typed client, strict shared contracts, trusted main IPC handlers, credential storage, and provider adapter. Keep provider code and secret access out of React, preload implementation logic, and database repositories.

```mermaid
flowchart LR
  Settings[AI settings and explicit test] --> Client[Typed client]
  Feature[Future feature with selected-context consent] --> Client
  Client --> Preload[Narrow preload API]
  Preload --> Main[Trusted main handlers and request limits]
  Main --> Keys[OS-protected credential storage]
  Main --> Adapter[One approved provider adapter]
  Adapter --> Provider[Approved HTTPS provider destination]
  Main --> Result[Validated safe result or error]
  Result --> Review[Renderer review; no automatic save]
```

Preserve sandboxing, context isolation, trusted sender/frame validation, denied permissions, and blocked renderer navigation and network requests. Provider access is a narrowly approved main-process capability, not an exception for arbitrary renderer networking. Reject caller-supplied destinations and redirects outside the approved policy. Add no remote UI, webview, hosted backend, telemetry, or autonomous agent.

Demo mode must remain offline and must not read or reuse normal-profile credentials. Do not seed real keys or perform live provider calls from Demo fixtures or automated tests. The implementation must explicitly define and verify profile isolation before enabling settings in any additional profile.

## Data and compatibility

Do not change existing application, activity, resume, Interview, or migration records merely to add configuration. Document the approved settings and credential format, atomic replacement/removal behavior, compatibility, and recovery separately before implementation. Any required database migration uses the next available schema version at that time, not a version reserved by this proposal.

The user pays the chosen provider directly using their own account. Do not invent prices, hard spending guarantees, or accurate monetary cost from token counts alone. Any displayed usage must distinguish provider-reported values from estimates, and unknown usage from zero. Broader usage dashboards and billing are outside this foundation.

## Acceptance and verification plan

No implementation or verification pass is claimed by this document. When implementation is authorized, use fictional data and mocked providers for automated coverage.

- Validate strict settings/test/request payloads, sender/frame checks, unknown fields, bounds, and rejected destinations. Confirm existing renderer restrictions remain intact.
- Verify no outbound call on startup, settings read/save, cancellation before send, or ordinary offline workflows. Test connection uses only the disclosed fixed payload and is the only provider-calling operation in this foundation.
- Test secure-storage unavailable behavior, save/replace/remove failures, profile isolation, restart persistence, and absence of credentials from logs, errors, renderer reads, database records, and backup/export paths.
- Test cancellation, timeout, invalid credentials, rate limits, model access failures, malformed output, oversized input/output, and late responses after edits or profile/context changes. Confirm there is no silent retry or failover.
- Future feature specs must add tests for content preview and consent boundaries, plain-text rendering, explicit acceptance, and preservation of saved data and unsaved edits on every failure path. These are not implemented generation features or foundation acceptance claims.
- Check accessible labels, keyboard navigation, focus restoration, masked input, and clear offline/error states manually on Windows. Review storage and network controls on the supported runtime.
- Any live smoke test requires separate explicit authorization, an approved nonpersonal payload, and a disclosed possibility of charges. Never use real keys in source or test fixtures. Record the exact revision and checks actually performed in a new verification report.

## Out of scope

AI resume rewriting, AI fit or hiring scores, generated STAR answers or interview feedback, OCR, file upload to providers, agents/tool execution, automatic application submission, employer contact, cloud sync, shared accounts or hosted key proxies, custom provider URLs, multiple-provider routing, automatic model selection, background generation, and packaging restoration.

Future feature specs may use this foundation after approval. [SPEC-005](005-base-cv-and-job-drafts.md) remains local keyword matching, [SPEC-006](006-master-resume-import-pdf-sanitized.md) remains local extraction, and [SPEC-009](009-interview-application-progress.md) remains manually authored preparation until separate AI feature work is approved.

[Proposed SPEC-011](011-ai-fit-assessment.md) defines AI fit assessment as a separate feature dependent on this foundation. Its content-bearing requests remain unavailable until that feature is approved and implemented.

The [proposed SPEC-009 Interview extension](009-interview-application-progress.md#proposed-extension-interview-progress-and-answer-tailoring) and [SPEC-012 Question Bank](012-question-bank.md) share a separate proposed answer-tailoring operation. Local question/answer management does not require AI; content-bearing requests require separate feature approval and consent.
