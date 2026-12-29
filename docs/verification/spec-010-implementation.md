# SPEC-010 implementation evidence

Status: source implemented; automated checks passed locally; manual and runtime acceptance pending.

## Scope

Implements AI Models & Keys settings, separate Google/OpenAI/Anthropic/OpenCode cloud cards, four localhost runtime choices, protected cloud-key storage, session-only local tokens, one explicit active model, fixed nonpersonal tests, and explicit bounded local model discovery. No resume, application, interview-answer, attachment, or other personal content generation API is exposed.

The implementation branch is `feat/spec-010-ai-settings-implementation`, based on `734e49e4366f7a5dec9202a5de5999aa248fa4fac9b54bab0e54ae9837fc9fab`. SPEC-012 and SPEC-009 implementation are not part of this change.

## Dependency metadata and installed tree

The user authorized proceeding without further dependency metadata verification. `package.json` contains exact candidate pins for `ai@7.1.1`, `@ai-sdk/google@4.0.133`, `@ai-sdk/openai@4.0.130`, `@ai-sdk/anthropic@4.0.115`, `@ai-sdk/openai-compatible@3.0.100`, and `@opencode/ai-sdk-provider@0.1.1`.

`package-lock.json` was regenerated with `npm install --package-lock-only --ignore-scripts` using npm 11.16.0 and installed with `npm ci --ignore-scripts`. The existing lifecycle-script blocking, exact pins, TLS checks, and release-age controls remained in place. All six direct packages resolved to their pinned versions with registry integrity metadata. The resolved transitive graph includes `@ai-sdk/gateway@4.0.163` through `ai@7.1.1` and `@ai-sdk/xai@5.0.68` through `@opencode/ai-sdk-provider@0.1.1`; application code does not import or enable either package. This lockfile and audit result do not establish publication provenance, adapter compatibility, or security certification.

## Storage and recovery

Main owns `userData/ai-settings/settings.json`, version 1. It stores validated nonsecret configurations, active ID, a revision, UUID credential references, and base64-encoded OS ciphertext. Cloud keys use Electron asynchronous safeStorage only on the supported Windows target. Other platforms and unavailable protection fail closed. A key requiring protection migration must be replaced rather than silently rewritten. Local tokens and successful-test timestamps are memory-only and clear on process restart, disposal, or detected external revision changes.

Writes use a private temporary file, file synchronization, and replacement, then reread the revision. Definite failures preserve prior committed data. Uncertain outcomes require reload. Corrupt or oversized files are not silently reset. The settings UI reads the committed revision separately and asks before discarding drafts; it never automatically resubmits keys. No SQLite migration is added. No forensic erasure, malware resistance, crash-memory protection, or backup exclusion guarantee is claimed.

## Source work performed

- Authored strict IPC schemas and a narrow preload API, with trusted main-frame checks before privileged operations.
- Authored main-only adapter selection and request policy, direct no-proxy transport, loopback DNS address pinning, redirect rejection, bounded responses, cancellation, and hard request deadlines.
- Authored staged settings UI, explicit per-request consent, empty replacement inputs, constant saved-key placeholders, active/not-ready state, safe reconciliation, and existing navigation/window-close guards.
- Stabilized the viewport with a reserved scrollbar gutter so switching between the taller AI Models & Keys tab and the shorter General tab cannot shift the page header's right-aligned Save settings button.
- Replaced the main process's top-level voided ready promise with an `app.once('ready')` callback and explicit rejection handling routed to the existing startup failure dialog, avoiding top-level promise-chain findings without using top-level await in the CommonJS bundle.
- Authored `tests/aiSettings.test.ts` and connected it to the existing test entry. Coverage includes schema and endpoint rejection, no automatic calls, ciphertext-reference snapshots, failed replacement preservation, session-token restart behavior, active credential removal, draft-test isolation, stale results, cancellation, deadline settlement, Demo isolation, and corrupt-file refusal. Protection and provider implementations in those tests are fictional injected doubles, not live cryptography or network evidence.

## Automated checks performed

- `npm install --package-lock-only --ignore-scripts` — regenerated the matching lockfile.
- `npm ci --ignore-scripts` — installed 62 packages from the lockfile.
- `npm run security:audit` — reported 0 vulnerabilities.
- `npm run typecheck` — passed.
- `npm test` — 173 passed, 1 skipped, 0 failed; includes a regression check for the stable scrollbar gutter.
- `npm run build` — passed; Vite reported a bundle-size warning above 500 kB, and the main bundle is 3.1 MB.

## Not executed

No Electron launch, database migration, live provider request, model discovery request, OS-backed `safeStorage` verification, packaged Windows check, or manual visual/accessibility test was performed. Unit tests use injected doubles, not live cryptography or network evidence. No acceptance, reachability, working-encryption, or release-security claim is made.

## Local acceptance still required

On the supported Windows runtime, verify async safeStorage behavior, key replacement/removal failures, account changes, and unavailable protection. Verify all four cloud adapters and all four localhost runtime protocols only with separately authorized fictional/nonpersonal requests. Confirm renderer network denial, sender rejection, redirects/proxies, loopback connection policy, bounded hostile responses, no secret leakage in errors/logs/diagnostics/backups, profile isolation, and failures at every persistence boundary.

Manually verify keyboard tabs and dialogs, dirty/busy navigation and close guards, save/reload reconciliation after uncertain commits, restart not-ready state, cancellation races, 360px wrapping, 900px stacking, and unchanged offline application/resume/interview workflows. UI, transport, IPC integration, real OS protection, and provider compatibility require further local coverage beyond the authored unit tests.


## Settings reference-layout follow-up, Dec 29, 2026

Source-only visual alignment with the supplied Settings HTML. Removed the AI Models & Keys badge beside Settings, retained the category tab, restored full-width white header/tabs, 2px tab underline, reference card typography/spacing, provider header and key-action grouping, 640px paired fields, 1024px outer columns, compact local rows, and dashed empty/General states. Added local SVG icons only; no remote assets or dependencies. Existing Job Companion shell/branding/fonts and security-specific copy and controls remain intentional adaptations.

Reviewed edited JSX and scoped CSS against the reference source and for accessibility/cascade issues. Retained active-provider credential-change feedback, all reset/removal actions, credential reveal/remask behavior, confirmation dialogs, and request handlers. No changes to presenters, contracts, main/preload, storage, credentials, providers, dependencies, or network policy.

No commands, installs, tests, typechecks, builds, Electron launch, database access, screenshots, or CI dispatch were performed for this follow-up. Earlier verification results above predate these changes and are not validation of this patch. Still required when execution is authorized: typecheck/tests/build, Settings visual comparison at 360/640/900/1024px and desktop widths, keyboard/zoom/forced-color checks, saved/replacement/removal and empty states, and confirmation dialog review. Exact pixel fidelity is not claimed.
