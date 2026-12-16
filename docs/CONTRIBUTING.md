# Agent workflow, UI design, and release checklist

## Working agreement

Use the specification as the behavior contract, issues as bounded work tracking, and tests as evidence. Do not generate separate long specifications for every small issue. Shared architecture and security rules remain central; issue descriptions hold feature-specific criteria.

## Read before work

[Product brief and MVP scope](product.md)
[Architecture and technical decisions](architecture.md)
[Security requirements and threat model](security.md)
First implementation slice: [SPEC-001 — Track a job application offline](specs/001-track-application.md).

## Workflow

1. Review proposed requirements and resolve blocking ambiguities. Confirm stack familiarity before adopting frameworks.
2. Design only the slice in Google Stitch, using fictional data and the required screen states.
3. Review design against the spec. A mockup does not authorize new behavior or replace security requirements.
4. Ask the coding agent for a bounded plan, changed areas, dependencies, and tests before implementation.
5. Implement one slice, review the diff, run checks, and inspect the Windows package.
6. Update the spec before implementing a changed requirement. Do not silently let code or mockups redefine it.

```mermaid
flowchart LR
  SPEC[Review spec and security rules] --> DESIGN[Stitch mockups]
  DESIGN --> REVIEW[Check mockups against spec]
  REVIEW --> CODE[Agent implements bounded issue]
  CODE --> TEST[Acceptance and security evidence]
  TEST --> HUMAN[Human review before merge]
```

## Initial Stitch prompt

Design a Windows desktop job application tracker for a private pilot. Use fictional English and Vietnamese data. Design the list, create/edit form, empty database, empty filtered results, field validation errors, saving failure, unsaved-change confirmation, and delete confirmation. Required fields are position and company. Show the remaining fields from SPEC-001. Preserve a clear distinction between job discovery source and submission route. Do not add AI chat, credentials, sync, or application submission to these screens. Use accessible labels, keyboard focus, and readable error messages. Treat generated code as untrusted draft output pending review.

## Coding-agent prompt

Implement only the selected issue and its linked spec. Read the product brief, architecture, and security contract first. Propose a plan and acceptance/security tests before editing. Do not add dependencies, permissions, network destinations, or scope without approval. Use fictional fixtures; never request real keys or CVs in prompts. Do not weaken protections to pass a test. Report changed files, actual checks performed, gaps, and unresolved risks. Do not claim a test passed unless it ran. Stop for unresolved product decisions.

## Repository documentation proposal

When the repository exists, copy and maintain these contracts as product.md, architecture.md, security.md, specs/001-track-application.md, and CONTRIBUTING.md. No repository has been modified by creating these Linear documents. Decide which location is authoritative and link the other; avoid independently edited duplicate requirements.

## Definition of done

* Acceptance criteria and non-goals checked against implementation.
* Type checks, relevant automated tests, and packaged Windows smoke test completed with actual results recorded.
* Security boundaries, logs, dependencies, and error paths reviewed.
* No secrets or real personal fixtures in commits or design artifacts.
* Known limitations documented; unresolved release blockers are not marked complete.

## Pilot release checklist

Install on both Windows computers; verify independent records and separate keys. Exercise offline tracking, consent before AI transmission, invalid-key handling, no saved-edit loss, Unicode, deletion, and backup/restore without keys. Confirm the distribution/signing approach without bypassing security warnings. Record version, setup, data location, rollback/recovery steps, and provider limitations. Confirm the final scope fits actual capacity rather than assuming one week guarantees completion.

---
Copied from [Linear source](https://linear.app/hanhng/document/agent-workflow-ui-design-and-release-checklist-0d4a33d0c3f5) on 2026-12-16. This is a snapshot, not an automatic synchronization.
