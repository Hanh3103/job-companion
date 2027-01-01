# Product brief and MVP scope

## Current implementation

- **Dashboard and Pipeline:** Track local applications from Dashboard and Pipeline. Pipeline has Board and List views, search by position, company, or location, combined status/work mode/location category/language filters, and four sort options. Position and company are required; the description is optional. New records default to Backlog. The remaining stages are Resume, Interview, Offer, Rejected, and Discard. Application details include scheduled interviews, personal entries, and read-only history.
- **Resume library:** Manage reusable master resumes, archive or restore referenced masters, detect duplicates, and manage application-specific uploads. A master can store LaTeX source, reviewed text, and an attached PDF. Separately, local PDF extraction creates a reviewable text draft with best-effort redaction. No OCR, DOC/DOCX text extraction, or LaTeX compilation is provided. Opening a saved or staged PDF hands an original temporary copy to the OS viewer; it does not extract or sanitize it.
- **Resume-stage application:** Choose a master, edit a draft, and attach a tailored file. AI tailoring and fit assessment run only after an explicit preview and consent, using the saved reviewed text and selected job context; results are model estimates, not a hiring probability, ATS certification, or verified measure of ability. Record an applied date separately after submitting externally. Progress labels do not represent an external submission or a pipeline move.
- **Interview-stage application:** Track HR, Behavioral, and Technical progress, write round-specific preparation notes, and practice built-in or personal questions with manually written STAR answers. These are saved locally; no AI generates answers.

There is no account, sync, application submission, AI provider integration or key management, company portal profile feature, or in-app backup/restore. The app displays job links as text. [Packaging is paused](../SECURITY.md); this is a source description, not a release or runtime verification claim.

## Historical planning snapshot

The brief below records the original pilot proposal and sequencing. Its proposed AI, profiles, backup/restore, and distribution work is not a list of implemented features, and its original deferral of PDF parsing predates the current local extraction workflow.

## Purpose

Help job seekers track applications, prepare tailored CVs, and practice interviews in one Windows desktop app. Organize preparation around CV and Interviews while keeping application status separate.

## Confirmed decisions

* One developer; requested one-week timebox, not a validated delivery forecast.
* Private pilot for the developer and one friend on separate Windows installations.
* Each user brings and pays for their own AI provider API key.
* Use coding agents for implementation and Google Stitch for UI design.
* Follow specification-driven development and a security-first approach.

## Proposed MVP cut

Core: manual tracking with all requested fields; company portal profiles without passwords; multilingual target roles; named master resume text and optional original-file attachments in a local library; one AI provider; editable job-specific CV drafts; question bank and editable STAR answers; local deletion, backup/restore, and Windows packaging.
Stretch: automatic extraction from pasted job descriptions; contextual career advice and recruiter-message drafting.
Deferred: PDF/DOCX parsing and OCR, motivation letters, company password storage, automated applications or account creation, job-board integrations, voice practice, formatted document export, cloud accounts/sync, auto-updates, and public distribution.
These scope cuts are recommendations to review, not evidence that deferred requirements were canceled.

## Main workflows

1. Save a position and description, review tracking details, and update application status.
2. Save named master resume text and per-application target roles in their original language; create an editable draft per job.
3. Practice questions using CV-grounded answers; edit Situation, Task, Action, and Result.
4. Later, request career and communication advice within the selected application.

## First delivery slice

Implement only [SPEC-001 — Track a job application offline](specs/001-track-application.md) first. It requires no AI provider or personal CV data. The remaining issues are backlog scope, not authorization for an agent to implement everything at once.

## Success evidence

Each pilot installation can independently reopen saved data. Core workflows preserve Vietnamese text and saved edits after failures. Generated claims are reviewed against fictional source CVs; unsupported personal facts block the affected feature. Local backup/restore and key removal are tested before sharing a build.

## Open decisions

Available focused hours, developer framework familiarity, AI provider/model and budget, supported Windows versions, installer/signing approach, and final MVP cut. No cycle allocations or delivery dates should be inferred from the one-week aspiration.

## Related guidance

[Architecture and technical decisions](architecture.md)
[Security requirements and threat model](security.md)
[Agent workflow, UI design, and release checklist](CONTRIBUTING.md)

---
Copied from [Linear source](https://linear.app/hanhng/document/product-brief-and-mvp-scope-51df5e271974) on 2026-12-16. This is a snapshot, not an automatic synchronization.
