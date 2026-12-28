# SPEC-010 implementation evidence

Status: source authored only, not validated for merge or release.

## Scope

Implements AI Models & Keys settings, separate Google/OpenAI/Anthropic/OpenCode cloud cards, four localhost runtime choices, protected cloud-key storage, session-only local tokens, one explicit active model, fixed nonpersonal tests, and explicit bounded local model discovery. No resume, application, interview-answer, attachment, or other personal content generation API is exposed.

The implementation branch is `feat/spec-010-ai-settings-implementation`, based on `734e49e4366f7a5dec9202a5de5999aa248fa4fac9b54bab0e54ae9837fc9fab`. SPEC-012 and SPEC-009 implementation are not part of this change.

## Dependency blocker

The user authorized proceeding without further dependency metadata verification. `package.json` contains exact candidate pins for `ai@7.1.1`, `@ai-sdk/google@4.0.133`, `@ai-sdk/openai@4.0.130`, `@ai-sdk/anthropic@4.0.115`, `@ai-sdk/openai-compatible@3.0.100`, and `@opencode/ai-sdk-provider@0.1.1`.

`package-lock.json` is intentionally unchanged because package execution is not authorized. It does not yet match the new manifest. Local lockfile regeneration and review are required before `npm ci`; this draft must not merge until the genuine resolved lockfile, publication age, integrity, transitive dependency review, adapter compatibility, and bundling are confirmed. No checksums were invented. Existing lifecycle-script blocking, exact pins, TLS checks, release-age controls, and security workflows are unchanged. Do not disable checks to work around the mismatch.

## Storage and recovery

Main owns `userData/ai-settings/settings.json`, version 1. It stores validated nonsecret configurations, active ID, a revision, UUID credential references, and base64-encoded OS ciphertext. Cloud keys use Electron asynchronous safeStorage only on the supported Windows target. Other platforms and unavailable protection fail closed. A key requiring protection migration must be replaced rather than silently rewritten. Local tokens and successful-test timestamps are memory-only and clear on process restart, disposal, or detected external revision changes.

Writes use a private temporary file, file synchronization, and replacement, then reread the revision. Definite failures preserve prior committed data. Uncertain outcomes require reload. Corrupt or oversized files are not silently reset. The settings UI reads the committed revision separately and asks before discarding drafts; it never automatically resubmits keys. No SQLite migration is added. No forensic erasure, malware resistance, crash-memory protection, or backup exclusion guarantee is claimed.

## Source work performed

- Authored strict IPC schemas and a narrow preload API, with trusted main-frame checks before privileged operations.
- Authored main-only adapter selection and request policy, direct no-proxy transport, loopback DNS address pinning, redirect rejection, bounded responses, cancellation, and hard request deadlines.
- Authored staged settings UI, explicit per-request consent, empty replacement inputs, constant saved-key placeholders, active/not-ready state, safe reconciliation, and existing navigation/window-close guards.
- Authored `tests/aiSettings.test.ts` and connected it to the existing test entry. Coverage includes schema and endpoint rejection, no automatic calls, ciphertext-reference snapshots, failed replacement preservation, session-token restart behavior, active credential removal, draft-test isolation, stale results, cancellation, deadline settlement, Demo isolation, and corrupt-file refusal. Protection and provider implementations in those tests are fictional injected doubles, not live cryptography or network evidence.

## Not executed

No dependency installation, lockfile generation, project command, test, typecheck, build, Electron launch, database operation, security scanner, live provider request, model discovery request, or manual CI dispatch was performed. Source readback or review is not runtime verification. No test-pass, compatibility, reachability, working encryption, accessibility, or acceptance claim is made.

## Local acceptance still required

Regenerate and review the lockfile with existing controls intact. Run the repository's approved checks and review security results. On the supported Windows runtime, verify async safeStorage behavior, key replacement/removal failures, account changes, and unavailable protection. Verify all four cloud adapters and all four localhost runtime protocols only with separately authorized fictional/nonpersonal requests. Confirm renderer network denial, sender rejection, redirects/proxies, loopback connection policy, bounded hostile responses, no secret leakage in errors/logs/diagnostics/backups, profile isolation, and failures at every persistence boundary.

Manually verify keyboard tabs and dialogs, dirty/busy navigation and close guards, save/reload reconciliation after uncertain commits, restart not-ready state, cancellation races, 360px wrapping, 900px stacking, and unchanged offline application/resume/interview workflows. UI, transport, IPC integration, real OS protection, and provider compatibility require further local coverage beyond the authored unit tests.
