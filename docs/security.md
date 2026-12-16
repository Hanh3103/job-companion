# Security requirements and threat model

## Status

Proposed security contract for review before coding. Requirements are release gates, not a claim that the application is already secure. Applies to both private pilot installations.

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
| Unsafe external link | Parse and validate allowed HTTPS URL; open only after explicit user action | Reject file, javascript, and unsupported schemes |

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

Record tests for offline behavior, input validation, IPC rejection, Unicode, failures, deletion, backup/restore, key exclusion, and adversarial job content. Inspect a packaged Windows build, not only development mode. Verify consent and provider-error behavior once AI is introduced. Resolve known critical/high-risk findings before sharing; document remaining risks and obtain explicit review.

## Out of scope and residual risks

No guarantee against malware running as the same user, device compromise, or provider retention. Installer signing and supported Windows versions require a decision before distribution; do not tell users to bypass security warnings. This is not a security certification.

Related architecture: [Architecture and technical decisions](architecture.md)

---
Copied from [Linear source](https://linear.app/hanhng/document/security-requirements-and-threat-model-470fe7a01328) on 2026-12-16. This is a snapshot, not an automatic synchronization.
