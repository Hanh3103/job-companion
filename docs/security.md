# Security requirements and threat model

## Status

This document separates current source-level controls from pilot release requirements. The requirements are gates, not security certification or evidence that a check has run. AI-provider, key management, and backup/restore controls are requirements for those features if introduced, not descriptions of an implemented feature.

## Current PDF trust boundaries

- **Pick and store:** File pickers are native and main-process owned. The renderer receives typed results and saved file metadata rather than an arbitrary path or file access. Original attachments and reviewed text are separate; stored originals are not sanitized by the extraction feature. Application data and attachments are not encrypted by the app.
- **Extract:** Import from PDF reads a bounded, selected local file and passes its bytes to a main-owned worker that rejects external PDF resources. The renderer only receives the schema-validated, best-effort-redacted draft or a safe error. Users review the draft before saving it. No OCR or AI provider is involved. The worker has time and resource limits, but it is not an OS sandbox; redaction is not anonymization. The app does not request remote extraction resources; behavior of user-selected files on mapped or network-mounted drives remains a local verification concern.
- **Open:** Open PDF passes an original, unsanitized copy from a main-owned temporary directory under the active profile’s `pdf-viewer` directory to the default OS PDF viewer. The external viewer is outside Electron’s sandbox and request controls. The app attempts cleanup on exit and on a later open for old, confirmed inactive sessions. Crashes or viewer locks can leave copies behind. Files remain subject to the OS account’s access controls; the app does not promise encryption or forensic erasure.

Electron renderer isolation, sandboxing, denied permissions, blocked HTTP(S) and WebSocket requests, and blocked navigation, new windows, and webviews still apply to the app window. Job links are validated HTTPS text, not browser actions. Do not confuse those protections with controls on the external OS viewer.

## Pilot requirements and threat model

## Assets and trust boundaries

Sensitive assets: CV content, application history, interview answers, login identifiers, API keys, backups. Untrusted inputs: pasted job descriptions, attachments, model output, imported backup data, and UI IPC requests. Boundaries: renderer → preload/main; main → filesystem/database; main → AI provider; app → external browser.

## Threats and required controls

| Threat | Required control | Evidence |
| -- | -- | -- |
| Malicious content gains desktop privileges | Sandbox and isolate renderer, disable Node integration, no arbitrary IPC, no privileged remote pages | Malformed IPC and executable-content tests |
| Input changes database queries | Validate payloads and use parameterized statements | Injection-like fixture is stored as text or rejected |
| API key disclosure | Main-process-only key access; OS-backed protection; never bundle, log, export, or send to unrelated endpoints | Inspect package, logs, errors, and backup |
| Prompt injection in job descriptions | Treat source text as data; no model-controlled tools, filesystem access, or automatic sends | Adversarial posting cannot trigger side effects |
| Undisclosed cloud processing | Show selected context and obtain consent before sending personal data | Cancel causes no request |
| Data loss | Atomic writes, safe migrations, restore validation, preserve edits on failure | Failed write/generation and backup-restore tests |
| Unsafe external link | Validate stored job links as allowed HTTPS URLs. If job-link opening is introduced, require explicit user action. | Reject file, javascript, and unsupported schemes |

## Mandatory controls

* Restrictive content security policy; no eval or unsanitized HTML rendering.
* Validate IPC senders and all payloads in the main process. Reject unknown operations and invalid enums/IDs.
* Do not record secrets or personal record content in logs or analytics. No telemetry by default for the pilot.
* Provide key replacement/removal; never silently fall back to plaintext secret storage.
* No company passwords, recovery codes, session cookies, or automated portal login.
* Local database and backups are not assumed encrypted. Clearly disclose location, sensitivity, and same-user/device limitations.
* Backups exclude keys. Restore validates format and versions before changes, preserves current data on failure, and does not trust arbitrary archive paths.
* Define deletion behavior for records, attached files, and drafts. Disclose that local deletion is not guaranteed forensic erasure and does not remove provider-retained data or existing backup copies.
* AI failures must not overwrite saved work; users review and accept generated replacements.

## Agent and dependency rules

Use fictional English/Vietnamese fixtures, not real CVs or keys. Never place secrets in source control, design prompts, or agent context. Review dependencies and lockfiles; use supported versions and inspect generated Electron configuration. An agent must not add permissions, network destinations, dependencies, or scope without approval. Do not disable protections to make a build pass.

## Release evidence

Record tests for offline behavior, input validation, IPC rejection, Unicode, failures, deletion, and current PDF and external-viewer paths. Verify backup/restore and key exclusion if those capabilities are introduced, and verify consent and provider-error behavior once AI is introduced. Inspect a packaged Windows build before distribution; packaging is currently paused. Resolve known critical/high-risk findings before sharing, document remaining risks, and obtain explicit review.

## Out of scope and residual risks

No guarantee against malware running as the same user, device compromise, or provider retention. Installer signing and supported Windows versions require a decision before distribution; do not tell users to bypass security warnings. This is not a security certification.

Related architecture: [Architecture and technical decisions](architecture.md)

---
The pilot requirements and threat model originated in the [Linear planning document](https://linear.app/hanhng/document/security-requirements-and-threat-model-470fe7a01328), copied on 2026-12-16. The two sources do not synchronize automatically.
