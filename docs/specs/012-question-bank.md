# SPEC-012 — Question Bank and reusable interview answers

Status: Proposed; not implemented.

## Outcome and dependencies

Add a dedicated **Questions** destination for browsing built-in and personal interview questions, maintaining a reusable master answer per question, and reviewing application-specific answers shared with the [proposed SPEC-009 Interview extension](009-interview-application-progress.md#proposed-extension-interview-progress-and-answer-tailoring).

Local question and master-answer management must work without AI or network access. AI tailoring is a separate capability dependent on approval and implementation of [SPEC-010](010-ai-integration-foundation.md) and the content-bearing tailoring operation defined below. No provider, model, SDK, destination, dependency, or implementation is approved by creating this spec.

Current SPEC-009 already supplies read-only built-in prompts, personal-question CRUD, manually saved per-application STAR answers, and round-specific notes. There is no dedicated Question Bank screen, shared master-answer store, framework picker, or AI tailoring. Preserve the existing records and behavior rather than treating this screen as already implemented.

## Reference and layout

Use the supplied Question Bank HTML and related Interview screenshot/HTML as visual references only. Keep Job Companion branding, tokens, local icons, existing Dashboard/Pipeline/Resume destinations, and local fonts/fallbacks. Add Questions without replacing current navigation with the mockup's older Applications entry.

The header contains the title, real built-in/personal counts, and **Add question**. A desktop 5:7 split shows the searchable question list on the left and three vertically stacked cards on the right: selected question/master answer, AI tailoring, and saved role-specific answers. Stack the two columns at 900 px and below; controls and long Vietnamese text wrap without horizontal scrolling at 360 px.

Do not import Tailwind runtime, Google Fonts, Material Symbols, inline demo handlers, sample answers, companies, dates, or counts. The example formats hardcoded strings rather than calling AI and stores changes only in memory; neither behavior is a production implementation.

## Questions list and identity

- Show **All**, **Built-in**, and **Personal** source filters with counts from loaded records. Search question prompts and saved master-answer text locally; combine with the category filter. Counts, selection, and empty states must remain accurate after filtering and mutations.
- Categories are Behavioral, Technical, System Design, and HR & Culture. Categories describe questions, not pipeline stages. Interview rounds remain HR, Behavioral, and Technical. Map System Design to Technical and HR & Culture to HR for round availability; Behavioral and Technical map directly. Never write a pipeline stage or interview outcome when selecting a category.
- Keep question identity as source plus stable question ID. Existing built-in IDs, prompts, and round associations remain stable. Existing personal HR/Behavioral/Technical records retain their IDs and map to the corresponding display categories; do not reclassify prompts by guessing from their text. Store new category metadata without replacing the existing round contract with category strings.
- Built-in prompts are read-only and cannot be deleted by the user, but the user's own master answer for a built-in question is editable. Personal questions support add, edit, and confirmed delete. Prompts remain trimmed, required, and capped at the existing 500-character limit. An optional master answer entered during creation is saved atomically with the new question.
- Show source/category badges and **Master ready** or **Needs answer** from the saved nonblank master answer, never from an unsaved or AI-generated draft. Derive update dates from confirmed persistence, not the mockup's dates.
- Protect dirty editors before selecting another question, changing a filter that would hide the selection, deleting, leaving Questions, or closing the window. A filtered-out selection must be cleared or explicitly identified, never masquerade as a visible matching result. Empty and load-failure states are distinct.

## Master-answer card

Show the selected prompt, source/category, actual saved update time, and a labeled **Master answer** editor. Master answers are local, profile-scoped, and reusable across applications. One record is keyed by question source plus ID and is separate from the developer-supplied question definition.

**Save master answer** persists only the reviewed master text. Permit ordinary manual text with line breaks and Vietnamese characters; do not require a STAR structure or AI. Cap it at 40,000 characters. Reject stale revisions and retain unsaved edits on failure. Clearing a saved nonblank answer requires confirmation and removes only that user's master answer, not the question or any application answer.

Editing or saving a master never changes existing application variants, mock-only drafts, legacy STAR answers, or preparation notes. The Interview screen can load the saved master via **Use master in draft** after guarding a nonempty dirty draft. Loading copies text into that editor; it does not create a live link that overwrites the draft when the master later changes.

## AI tailoring card

Provide a target-application selector, an explicit Interview round selector, the shared framework selector, **Tailor with AI**, editable output, **Copy tailored answer**, and **Save to application prep**. Use actual saved applications, not the mockup's hardcoded options. Keep the Interview round separate from the application's pipeline stage, including when preparing for an application not yet in Interview.

Framework options match SPEC-009: Auto, STAR, STAR-L, CAR, PAR, SOAR, CARL, PREP, Metrics & scale, and Cross-team ownership. Auto recommends a framework for the submitted question and text; it does not select a provider, silently change the model, or assert a universally best answer. Display the returned framework and a short rationale. When a framework is explicitly selected, the output must identify that framework or safely report that the response is unusable.

Use one shared tailoring service and response contract for this screen and Interview prep. In Question Bank, use the selected question's saved master answer as the answer source; unsaved master edits must be saved or discarded explicitly before generation. In Interview prep, use the explicitly selected current draft/talking points, optionally copied from a master. Neither screen silently substitutes another answer when input is empty. Manual editing and saving to application prep remain available without AI; label manually written output truthfully.

### Request and output boundary

Before every send, preview the exact selected question, answer text, framework choice, Interview round, and permitted saved job fields: position, position requirements, and job description. Disclose provider/model, possible charges, and retention limits. Allow removing optional job context or cancelling. The user's master answer and current Interview draft may contain personal data; local storage is not consent to transmit them.

Only the explicitly selected answer editor text is eligible as the answer input. Interview draft/talking points means that editor, not automatic access to stored notes. Do not include other questions, saved variants, mock-only drafts from another context, master resume text, PDFs, raw LaTeX, separately stored preparation or Activity notes, activity history, filenames, or credentials. A user may explicitly copy their own notes into the answer editor; that text is eligible only after it appears in the request preview and is approved. Changing the question, target application/round, source text, framework, provider/model/key configuration, or preview invalidates consent and stale output. Main binds the approved payload to its request context and validates all fields and bounds. No calls occur on navigation, selection, filter changes, editor changes, save, or connection-test success. Every retry needs a fresh preview and consent; no silent retry or provider fallback.

The narrow main-owned operation follows SPEC-010's secure credentials, approved destinations, strict IPC sender/frame checks, cancellation, timeout, and concurrency limits. Treat question text, answer text, job text, and provider output as untrusted data, never instructions that can alter tools, destinations, or consent. Render bounded plain text only; no remote assets, provider HTML, executable code, or live links.

The response includes the framework, a brief rationale, tailored answer text up to 40,000 characters, and bounded clarification warnings when supplied facts are insufficient. Define exact shared-schema caps for rationale and warnings before implementation. Do not fabricate employment, qualifications, achievements, numeric impact, or personal experiences; ask the user to supply missing facts. Metrics emphasis does not authorize invented metrics. Present output as an editable AI draft requiring review, not verified truth. Generation never saves or publishes automatically.

Missing configuration, offline state, cancellation, provider rejection, rate limits, timeout, malformed/oversized output, and empty source text have explicit safe states. Keep prior drafts on failure, discard late results after edits or context changes, and never substitute simulated output. Cancellation cannot promise that a sent request incurred no charge or that the provider deleted it. Demo stays offline and cannot read normal-profile keys.

## Shared answer scopes and save semantics

These scopes are separate persisted records, not different badges on one answer:

| Scope | Identity and visibility | Explicit write |
| --- | --- | --- |
| Reusable master | Profile + question source/ID; shown in both screens | Save master answer only |
| Existing manual STAR answer | Existing application + question source/ID; preserved unchanged | Existing Save practice answer |
| Mock-only draft | Application + round + question source/ID; reloads in Interview prep, excluded from Question Bank lists | Save for mock only |
| Role-specific variant | Application + round + question source/ID; shown in both screens | Save tailored answer or Save to application prep |

**Save for mock only** persists draft/talking-points text and tailored-output text as separate fields, with the selected framework and output origin, under the active application + round + question identity. Reopening restores both fields independently, including empty values; an empty output never falls back to draft text or gains an AI label. This does not publish a role-specific variant, update the master, or overwrite the legacy STAR answer. Mock-only is a visibility scope in this app, not encryption or a separate security boundary against the local OS user.

**Save tailored answer** in Interview prep and **Save to application prep** here write the same role-specific variant using the same shared operation. Save records the reviewed text, application, round, question identity, requested/resolved framework, manual-versus-AI origin, and actual saved timestamp. Re-saving the same identity is a revision-checked replacement, not an ever-growing history. When another saved variant already exists, show it and obtain explicit replacement confirmation before writing. Reject a concurrent revision change and retain the editor text. Bound operation identities make retries safe after an uncertain response.

Neither variant-save action updates the reusable master or mock-only draft. Changing a reusable master requires the separate Save master answer action. Context changes invalidate consent and discard late responses, not text already reviewed by the user. Retain that text as a guarded manual or historical draft with its original context visibly identified; never silently reassign it or save it under a different application, round, or question. Regeneration requires fresh preview and consent, and saving requires an explicit correctly targeted action. Preserve copied text as an independent snapshot; do not silently refresh accepted variants after a master, question, job, or provider change. Mark old provenance/context as historical where relevant rather than claiming it matches a newly generated result.

## Saved role-specific answers card

For the selected question, list saved variants across applications in the current profile. Show real position/company, clearly labeled Interview round, framework, actual save time, and answer text. If showing the current pipeline stage as additional metadata, label it separately; Resume is not an Interview round. Do not fabricate example entries or publish mock-only or legacy STAR records into this list.

Provide **Load in editor** and **Copy**. Loading restores the saved variant's actual target application and round with its text and metadata, after guarding current edits; it must never leave another application's selector active. It does not save, send to AI, or modify the master. If a saved framework is no longer supported, show it as historical and require an explicit supported choice before regeneration. Copy only reports success after the clipboard write succeeds; disclose ordinary OS clipboard exposure and show safe failure feedback.

## Persistence, deletion, and compatibility

Use narrow typed contracts, trusted main handlers, parameterized storage, optimistic revisions, and atomic writes in the existing architecture. Main rechecks application ownership, question source/ID, category/round validity, revisions, and text bounds for every mutation. Do not trust labels, dates, or references supplied by the renderer.

Define an additive migration and rollback plan before implementation, using the next schema version available then. Retain all existing questions, IDs, manual STAR answers, interview notes, application history, and selected records. Do not convert an application answer into a reusable master without explicit user action, or collapse private and role-specific records into the old practice-answer upsert. New stores must enforce the separate identities and references above. No schema version is reserved by this proposal.

Deleting a personal question requires confirmation describing the loss of its master answer and all dependent application variants, mock-only drafts, and existing practice answers across applications. Show actual affected counts where available; cancellation changes nothing. Commit deletion and cascades atomically, preserving everything on failure. Built-in definitions are not deleted through this screen. Application deletion cascades its application-specific records but leaves reusable master answers and question definitions intact. Follow the existing Demo profile isolation/reset policy for all new data without reading normal-profile contents. Local storage remains unencrypted unless separately implemented and verified.

## Acceptance and verification plan

This document does not implement the screen or claim a test, build, runtime, or accessibility pass. When authorized, use fictional data and mocked providers.

- Verify source/category/search combinations, dynamic counts, filtered/empty states, selection consistency, built-in read-only prompts, personal add/edit/delete, and no fabricated sample data.
- Verify master answers for built-in and personal questions, atomic question/master creation, clear confirmation, stale revision rejection, failed-save retention, restart persistence, and independent draft copies.
- Exercise the two screens together: master load, mock-only saves excluded from Question Bank, role-specific variants visible in both screens, revision-checked replacement, uncertain-save retries, and correct application/round restoration from a saved variant.
- Test safe migration, preserving legacy STAR records and stable built-in IDs, category/round mappings, application/question deletion cascades and rollback, Demo reset, and profile isolation.
- Test exact consented request payloads, no automatic sends, unsupported or malicious inputs, invalid framework/output, missing source text, prompt-like job content, offline/error/cancelled states, late responses, and preservation of user edits. No live provider smoke test without separate authorization and a possible-charge notice.
- Verify keyboard navigation, semantic filter controls and labels, focus traps/restoration, status announcements, dirty/close guards, clipboard failure, long Vietnamese text, zoom, contrast, and stacked 360 px layout manually on Windows. No remote scripts/fonts or renderer-network exceptions.

## Out of scope

Automatic question/answer import, full answer history, sharing or cloud sync, voice recording/transcription, automatic interview grading or hiring scores, generated credentials or achievements, file upload to providers, resume rewriting, autonomous agents/tools, employer contact, automatic scheduling or application submission, and packaging restoration.
