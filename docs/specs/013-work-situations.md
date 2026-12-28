# SPEC-013 — Work Situations and saved playbooks

Status: Proposed; not implemented. Documentation only.

## Outcome and boundaries

Add a dedicated **Work Situations** destination for browsing communication/workplace scenarios, adding personal scenarios, maintaining a local solution/playbook for each, and optionally drafting a response with the explicitly configured AI model. Manual browsing, creation, solution editing, saving, clearing, and deletion work offline without AI.

Work Situations are not interview questions, application activities, interview rounds, or role-specific answers. Do not insert these records into SPEC-009/012 stores, change pipeline stages, or implicitly copy their content into interview preparation. Users may copy text explicitly. This feature does not require SPEC-012 to ship first.

AI drafting depends on an approved, implemented, locally verified [SPEC-010 foundation](010-ai-integration-foundation.md) and a new narrow content-bearing operation defined here. The existing SPEC-010 implementation draft is not evidence that generation, provider compatibility, or protected-key behavior works. This document does not implement that operation, approve dependencies, run code, or authorize live requests.

## Source and precedence

The supplied [Work Situations HTML](https://uploads.linear.app/84070db9-ffe2-4859-abc6-fb5c7801bda6/e902e1a5-240e-4b07-b304-af62fec65d29/bafb990d-e15e-4d59-9acf-07b892ceec15) contains 685 lines. It is a design/interaction reference, not production code or persistent data. The [SPEC-013 design contract](../../design/SPEC-013.md) records exact source measurements, text, component order, semantic colors, responsive behavior, and intentional adaptations. Both documents are required implementation inputs.

Keep Job Companion branding, shared tokens, local icons/fonts, and current navigation destinations. Do not import CareereLift branding, Tailwind runtime/CDNs, Google Fonts, Material Symbols, relative demo-page navigation, inline event handlers, or demo data as personal records. Do not execute or embed the uploaded HTML.

The HTML mutates an in-memory array, hardcodes dates, fabricates AI output from a template, reports clipboard success on failure, and can discard unsaved edits. Those behaviors are explicitly superseded below.

## Screen composition

The header contains **Work Situations**, an actual `N built-in · M self-added` summary pill, the reference subtitle, and **Add situation**. A dismissible feedback banner follows it. On wide screens, use a 5:7 list/detail split with a 16px gap. The right column contains the solution card followed by the AI support card, not a third unrelated feature panel. Exact dimensions and breakpoint interpretation are in the design contract.

Add Work Situations as its own sidebar destination, after Questions when Questions exists and before Settings when Settings exists. Retain Dashboard/Pipeline/Resume and any other existing destinations; the mockup's Applications entry does not replace them. Neither navigation entry is evidence that an unimplemented neighboring feature is available.

The initial catalog has the six built-in scenarios below and zero self-added scenarios in a new profile. The reference's three self-added examples, nine-item counts, stakeholder note, and dated timestamps are fictional examples, not onboarding records.

## Scenario identity and initial catalog

Use source plus stable ID as identity. Built-in definitions are versioned packaged data with stable IDs; title, type, context, and default example solution are not user-editable or user-deletable in this scope. Users can edit or clear their own solution override for any built-in scenario. Self-added records have main-generated UUIDs and source fixed by main, not renderer-supplied ownership labels.

Use these six reference titles, contexts, and default example solutions as the initial built-in catalog. The proposed IDs are stable once introduced; do not derive them from array position, title text, or current time. Default solutions are illustrative communication examples, not personalized or authoritative advice.

| Stable ID | Type | Title | Context |
| --- | --- | --- | --- |
| ws-scope-creep | Communication | Push back on mid-sprint scope creep without sounding uncooperative | PM requests an urgent unestimated feature two days before sprint freeze. |
| ws-conflicting-priorities | Workplace | Handle conflicting priorities from two senior stakeholders | Engineering Lead wants tech-debt cleanup while Product Director demands new onboarding. |
| ws-milestone-slip | Communication | Deliver bad news early when a milestone will slip | An external API dependency is failing integration tests and will delay release by 3 days. |
| ws-review-feedback | Workplace | Respond constructively to harsh or vague code review feedback | A reviewer leaves terse comments questioning your architecture without suggesting alternatives. |
| ws-incident-explanation | Communication | Explain a complex production incident to non-technical leadership | Executives want to know why checkout was slow for 18 minutes and how it stays prevented. |
| ws-focus-time | Workplace | Protect deep-work focus time in a meeting-heavy team | Ad-hoc syncs and Slack pings interrupt architecture work every afternoon. |

Default example solutions, in the same ID order, preserve the supplied reference content.

1. **ws-scope-creep**. Acknowledge the business urgency first, then lay out the concrete trade-off: "We can ship this by Thursday if we move Ticket B to next sprint, or keep the current scope and start this first thing Monday. Which priority works best for launch?"
2. **ws-conflicting-priorities**. Bring both leads into a 15-minute alignment thread with a single ranked list showing effort and risk. Ask them to confirm the #1 priority together so you are never silently dropping either commitment.
3. **ws-milestone-slip**. Flag the delay the moment it is known—never at standup on release day. State the root cause in one sentence, the revised ETA, and the mitigation option (e.g. feature flag or mock fallback).
4. **ws-review-feedback**. Assume good intent and move from async text to a 5-minute pairing call: "Thanks for flagging this—want to hop on a quick call so I make sure I address the edge case you’re seeing?"
5. **ws-incident-explanation**. Skip stack traces. Lead with user impact, duration, immediate fix, and the permanent safeguard: "A cache bottleneck slowed checkout for 18 minutes; we cleared it at 10:18 and added automated capacity alerts."
6. **ws-focus-time**. Block two 2-hour focus windows on the shared calendar, set Slack status with response expectations, and offer a dedicated 15-minute office-hours slot for quick questions.

These durations, dates, names of work items, and operational details belong only to clearly labeled built-in examples. They must never be substituted for facts about the user's situation or copied into an AI response as personal achievements, commitments, or verified events.

For each built-in scenario, effective solution means the user's persisted override when one exists, including an intentionally empty override; otherwise it means the packaged default example. Display **Built-in example · not personalized** until an override is saved. An intentionally cleared override must not fall back to the example after navigation, restart, or catalog update. Future catalog changes never overwrite user overrides.

## Browse, search, and select

- Source filters are **All**, **Built-in**, and **Self-added**, each with global loaded-record counts, independent of search/type. Also announce `X matching situations` so a global count cannot be mistaken for the visible result count.
- Search is local, case-insensitive, trimmed substring matching across title and context only. It does not search saved solutions, notes, other profiles, or provider output. Combine search, source, and type with AND. Types are exactly **Communication** and **Workplace**; **All types** clears the type restriction.
- Keep built-ins in the catalog order above. List self-added records newest-created first, using stable ID as a deterministic tie-breaker. In All, show the self-added group first, then built-ins. There is no extra sort control in this scope.
- Initial selection is the first visible record. Selecting a row loads its own metadata and effective saved solution, never generates AI output, and never changes another record. Selected row, detail heading, and operation identity must always agree.
- When a filter would hide a dirty selection, resolve the dirty guard before committing the filter. Save/discard then select the first remaining match; cancel restores the previous filter and focus. With no dirty edits, select the first remaining match directly. No match means a cleared detail/AI selection, not a hidden record that remains editable.
- An empty profile-specific collection, zero filter matches, loading, read failure, and stale data are distinct states. A read failure is not a zero count or permission to recreate/reset records. Provide retry without silently discarding drafts.
- Each row shows source/type badges, title, and **Solution ready** or **Needs solution**. Readiness uses trimmed persisted effective text, not a nonempty unsaved editor or generated draft. Built-in examples may be ready, but remain labeled as examples in detail.

## Add and delete personal scenarios

After resolving any current dirty screen state, **Add situation** opens **Add Work Situation**. Required title, type, optional context, and optional initial solution match the design contract. Main trims title and context edges and rejects blank titles; preserve internal whitespace, newlines, Unicode, and Vietnamese text in context/solutions. An empty context stays empty, with **No context added** as UI helper text; do not store the mockup's generic fallback sentence as user-authored context.

Creation writes the scenario and any initial solution atomically, with actual creation/update timestamps, revision, and identity. On success, close/reset the modal, reset source/type/search to All/All types/empty, select the new scenario, and announce that filters were reset to show it when necessary. On failure, retain all fields and focus the error summary/invalid field. Prevent duplicate submission; after an uncertain commit, reconcile the operation ID rather than creating the scenario twice.

The modal's close icon, Cancel, Escape, backdrop click if supported, sidebar navigation, and window close all respect dirty/busy guards. Closing a clean or explicitly discarded modal resets it. Do not erase a dirty modal just because the user clicked outside it.

Title/type/context editing after creation is not shown by the supplied design and is out of scope for this first version. Self-added solutions remain editable. Built-in metadata cannot be changed through a forged mutation.

**Delete** appears only for a selected self-added scenario. Confirm its actual title and that its saved solution and associated current drafts will be lost. Resolve dirty edits first. Cancellation changes nothing. Main rechecks source, profile ownership, identity, and revision and deletes the scenario and its solution atomically. Failure preserves everything. Select the first remaining visible match after success, or show the genuine empty state. Deletion never deletes an interview question, master answer, application variant, or another profile's records.

## Solution editor and save semantics

Show source/type badges, title/context, actual saved solution time, and **Saved Solution / Playbook**. Use **Built-in example · not personalized** for an untouched packaged example and **No saved solution** for a new blank personal solution. Format confirmed timestamps with the user's locale/timezone; store actual UTC times. Never ship `Updated 20 Dec 2026` or `28 Dec 2026` as record timestamps.

The editor is plain text with line breaks and vertical resizing. **Save solution** is the only action that persists edits after creation. A successful save updates that record's solution revision/time and row readiness; it does not regenerate AI output, update catalog definitions, or write to interview/application stores. A blank save after previously nonblank effective text requires clear confirmation. Built-in clearing writes an explicit empty override rather than deleting the override and revealing the example again.

Use optimistic revisions and an operation ID for mutations. A definite failure retains both the old saved solution and current editor. A stale or uncertain outcome offers reading the committed version without discarding the draft first; replacing the editor requires an explicit choice. Never automatically retry or overwrite another writer's revision. Show **Unsaved changes** separately from the persisted readiness badge.

Guard dirty manual text, edited/unapplied AI text, note/approach changes, and creation fields before changing selection, hiding it with filters, deleting, leaving the screen, or closing. Offer Save where valid, explicit Discard, and Cancel; do not pretend saving a solution also saves an AI note or unapplied output. If the user needs to retain AI text, apply it to the solution editor and save deliberately, or copy it. Busy writes cannot be abandoned with a false success message.

For mixed dirty states, **Save solution** saves only the manual solution and then rechecks the pending navigation. If an unapplied/edited AI draft or changed note/approach still exists, keep navigation pending and explicitly offer to discard that remaining transient state or stay and edit. Do not close the guard as if every field was saved. Cancel preserves all remaining state; a solution already confirmed saved stays saved. Creation has its own Save situation action, and its dirty form must be resolved independently.

## AI Solution Support

Preserve the reference card, **Scenario advisor** pill, **Response approach**, **Stakeholder / goal note**, **Generate AI solution**, editable **AI-Suggested Response & Action Plan**, **Copy AI draft**, and **Apply to saved solution**. Exact labels and ordering are in the design contract.

Approaches are exactly:

| Stored value | Display label |
| --- | --- |
| diplomatic | Diplomatic & collaborative |
| boundary | Direct & boundary-setting |
| executive | Executive & solution-first |
| deescalate | De-escalation & empathy |

Default to diplomatic for a newly opened scenario. The stakeholder/goal note starts empty, not with the mockup's Tech Lead/PM value. Approach, note, consent preview, and output are transient guarded editor state, not silently persisted profile preferences. They never bleed into another scenario. Manual solution save never regenerates or replaces the AI editor. Switching back may discard only state the user explicitly chose to discard; no background restoration from another scenario is allowed.

Until the feature-specific generation operation is implemented, keep the card truthfully unavailable, with working manual playbooks. Missing/invalid/expired model credentials show **AI unavailable — configure a ready active model in Settings** and a guarded Settings navigation action. Configuration, activation, connection-test success, list loading, selection, filtering, typing, solution saving, and opening the card never send a request. No automatic provider/model selection, fallback, background drafting, or simulated response.

### Exact outbound preview and consent

Before every request or retry, preview the exact scenario title/type/context, selected approach, and user-entered stakeholder/goal note. An explicit unchecked-by-default **Include current solution text** option may add the exact current solution editor text, including unsaved edits; name its source as a built-in example, saved solution, or unsaved solution draft. Do not silently substitute the saved version for the text the user approved. Editing/removing any preview field changes the approved payload and invalidates previous consent.

Disclose the actual active provider/model and destination, possible charges, provider retention uncertainty, and that a localhost runtime may log or forward data. Scenario context and stakeholder notes may contain confidential or personal information. Local storage does not grant transmission permission. Preview provides Cancel and an explicit send action. No checked consent by default, remembered consent, or automatic retry.

The request contains only the approved scenario fields, approach, optional solution text, and stakeholder note, plus app-owned operation/configuration/revision metadata. Exclude other scenarios, other solutions, applications, job descriptions, interview records/notes, resumes, PDFs, LaTeX, activity history, usernames, filenames, clipboard content, and credentials. The selected provider credential is resolved in main, never added to the user-content preview or returned to the renderer.

Bind approval to profile, source/ID, scenario and saved-solution revisions when used, exact edited field values, approach, selected active configuration/model, and credential/configuration revision. Main rechecks the exact approved context immediately before dispatch. Any change invalidates pending consent; cancellation/context changes fence late results. A stale result must never overwrite a new scenario, current manual edits, or previously reviewed output.

### Main-owned generation and response

Add a dedicated typed Work Situations drafting operation rather than a generic prompt/fetch/SQL/generation IPC. Keep SPEC-010's settings/test/discovery contracts unchanged. Reuse its trusted-frame checks, protected credentials, explicit provider choice, endpoint/redirect/proxy policy, cancellation, safe errors, and concurrency enforcement. Any generation-specific transport bounds are main-owned and operation-specific; do not loosen the fixed test operation to accommodate personal content.

Treat scenario text, notes, optional solution text, and output as untrusted data, not instructions that can change destinations, tools, identity, or consent. No agents, tools, external retrieval, files, code execution, or renderer networking. Use a fixed app-owned drafting instruction that asks for a practical script and next steps in the requested approach, preserves supplied facts, and identifies missing information rather than fabricating events, authority, achievements, dates, numeric impact, or commitments. Built-in examples are examples, not proof of the user's experience. Present guidance as an editable draft requiring judgment, not guaranteed HR, legal, safety, or employment advice.

Render bounded plain text only, in the editable textarea, with recognizable **Suggested Script:** and **Next Step:** sections. Reject empty, malformed, oversized, or structurally unusable output safely; do not replace it with the demo's canned text. Treat markup and URLs as inert text. Preserve the prior reviewed draft on failures. Keep explicit origin metadata for generated versus manually edited text, without claiming that edits are verified AI output.

Proposed feature-specific limits, filling gaps in the HTML rather than describing existing behavior:

| Boundary | Limit |
| --- | --- |
| Scenario title | 1–500 characters after trimming |
| Scenario context | 0–8,000 characters |
| Saved solution | 0–40,000 characters |
| Stakeholder/goal note | 0–2,000 characters |
| AI reviewed user-content fields combined | At most 52,000 characters, and the complete serialized outbound request must fit 64 KiB |
| AI output editor from one response | 1–8,000 characters after nonblank validation |
| Provider response body | At most 64 KiB before parsing |
| Requested model output | At most 1,000 output tokens |
| Generation deadline | 30 seconds, including credential resolution and transport; must settle even if an adapter stalls |
| Concurrency/retries | One content-generation operation at a time per profile; zero automatic retries |

Use shared character-count semantics between renderer and main, with main authoritative; enforce byte limits on UTF-8. Reject excess without silent truncation. Explain how the user can shorten the reviewed payload and request fresh consent. Token/time limits are request controls, not guarantees about cost, response quality, provider compliance, or latency. Preserve stricter approved shared protections where applicable; review adapter support before enabling the operation.

Show generating status and **Cancel request**. Disable conflicting activation/save/delete/selection actions or route navigation through cancellation and dirty guards. Cancellation must settle the caller, invalidate the operation identity, and prevent late dispatch/publication. It cannot promise that a request already sent was free or deleted by the provider. Offline, authentication rejection, rate limit/quota, timeout, canceled, malformed response, unavailable protection, and stale-context failures have distinct safe states without raw provider bodies or secrets.

### Copy and apply are not save

**Copy AI draft** copies the currently visible nonblank text only on explicit action. Report success only after the permitted write succeeds; unavailable or rejected clipboard access shows failure and retains the text. Do not read the clipboard, broaden permissions, or promise clipboard confidentiality. Copy remains useful for historical or manually edited text, with its provenance shown.

**Apply to saved solution** stages a copy into the current solution editor only. The reference label is retained with adjacent help, **Replaces the editor only. Save solution to store it locally.** If the editor already contains different nonblank text, show a replacement preview/confirmation before changing it. Applying does not persist, call AI, regenerate output, nest draft headers, or change another scenario. The user then reviews and selects **Save solution**.

Generated output becomes stale when its approved input or provider context changes. Preserve it with a visible historical/stale label rather than deleting reviewed text. Do not apply a stale output as if it matches current context; require an explicit review-as-manual confirmation, or regenerate with fresh preview/consent. No silent reassignment to another source/ID. Failed generation or cancellation retains both solution and AI editor contents.

```mermaid
flowchart LR
  A[Select scenario] --> B[Edit local solution]
  B --> C[Save solution explicitly]
  A --> D[Choose approach and note]
  D --> E[Review exact payload and model]
  E -->|Cancel| D
  E -->|Explicit send| F[Main-owned bounded request]
  F -->|Failure or cancellation| G[Keep existing editors]
  F -->|Matching valid result| H[Review editable AI draft]
  H -->|Copy| I[OS clipboard]
  H -->|Confirm editor replacement| B
```

## Persistence and compatibility

Use the existing feature-oriented view/presenter/client/shared-contract/main-handler/service/repository architecture and parameterized SQLite storage. Introduce additive scenario and solution stores scoped to the active profile, with stable source/ID identity, actual timestamps, optimistic revisions, and mutation operation IDs. No schema version is reserved here; choose the next available version when implementation begins and document migration/rollback.

Persist self-added title/type/context and optional initial solution atomically. Persist built-in overrides separately from packaged definitions, including explicit empty values. No AI note, consent payload, response body, or unapplied editor is silently written to logs, diagnostics, settings, backups, or another feature's records. Saving an accepted solution is the explicit durable write; existing local DB contents are not encrypted merely because cloud keys use OS protection.

Preserve all existing applications, question IDs, manual STAR answers, interview notes, master/variant proposals, resume files, and activity history. Built-in catalog upgrades preserve overrides. Demo uses only its isolated profile and fictional data, remains offline, and never reads normal-profile keys or personal scenarios. Reset follows the existing explicit Demo reset policy, not an implicit database wipe.

## Acceptance and verification plan

No implementation, screenshot-parity, test, build, runtime, migration, security-scan, or accessibility pass is claimed. When authorized, use fictional records and mocked providers; live requests need separate explicit authorization.

1. Verify six stable built-ins, no preseeded self-added records, example provenance, immutable metadata, editable overrides, intentional empty overrides, and catalog-upgrade preservation.
2. Verify source/type/title-and-context search combinations, global versus matching counts, deterministic ordering, saved readiness, dirty filter cancellation, selection consistency, empty states, read failure, and retry.
3. Verify modal required/optional fields, bounds, Unicode, blank context, atomic initial solution, duplicate-submit and uncertain-commit reconciliation, created-record visibility, and failed-create field retention.
4. Verify revision-checked saves/clear confirmation, actual timestamps, failed/uncertain saves, explicit committed-version reconciliation, restart persistence, immutable built-ins, confirmed personal deletion, and transactional failure preservation.
5. Verify no cross-write to questions/applications, additive migration/rollback, main-side ownership checks, injected source/ID rejection, profile isolation, and Demo reset/offline behavior.
6. Verify AI-not-configured states and no automatic sends. Inspect the exact outgoing fields, opt-in current editor inclusion, no unrelated data, fresh consent after every relevant change/retry, main-owned destinations/credentials, and operation-specific limits.
7. Verify malformed/oversized output, prompt-like input, unavailable protection, offline/auth/quota errors, deadline settlement, cancellation before and after dispatch, stale/late responses, and retention of both editors. No simulated success or raw secret/provider error leakage.
8. Verify copy success/failure, no clipboard reads, apply-to-editor confirmation, no auto-save/regeneration, stale output review-as-manual behavior, save provenance, and no fabricated facts/commitments in acceptance fixtures.
9. Run the full [design acceptance checklist](../../design/SPEC-013.md#design-acceptance-checklist), including keyboard interaction, focus restoration, error announcements, contrast, 200% zoom, long Vietnamese text, 360px layout, and existing offline workflows.

## Out of scope

Application-specific variants, shared question/answer storage, self-added title/type/context editing after creation, additional scenario types, import/export, cloud sync, collaboration, solution history, speech/recording, autonomous actions, employer contact, scheduling, task execution, legal/HR determinations, performance or hiring scores, file upload to providers, new provider packages, arbitrary endpoints, automatic model routing, model installation, and packaging restoration.
