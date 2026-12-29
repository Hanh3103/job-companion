# SPEC-001 - Track a job application offline

## Current implementation

The original scope below is preserved as a historical snapshot. The local application workflow is implemented in source; see the [spec index](README.md) for verification status. The current statuses are Backlog (the default), Resume, Interview, Offer, Rejected, and Discard. Saving opens the saved application’s detail screen. Back returns to the pipeline, where deadline order is the default and other sort orders are available. See [SPEC-002](002-application-pipeline-and-detail.md) and [SPEC-004](004-pipeline-search-filter-and-sort.md) for current navigation, stages, and filtering.

## Original status and ownership

Draft for review. Implements the first vertical slice of [HAN-2](https://linear.app/hanhng/issue/HAN-2/create-and-update-locally-saved-job-applications). No AI or network access. Shared rules apply from [Architecture and technical decisions](../architecture.md) and [Security requirements and threat model](../security.md). These detailed rules are proposals until reviewed, not inferred user decisions.

## Outcome and story

As a job seeker, I want to manage applications locally so that I can track opportunities offline. Create, find, edit, and delete an application; preserve saved values across restart, including Vietnamese characters.

## Fields

| Field | Requirement and validation |
| -- | -- |
| Position | Required trimmed non-empty text |
| Company | Required trimmed non-empty text |
| Location | Optional free text |
| Location category | Optional Domestic / Overseas; never infer |
| Work mode | Optional Remote / Onsite / Hybrid |
| Submission route | Optional Company HR portal / Third-party recruitment site |
| Application link | Optional absolute HTTPS URL; inert text in this slice |
| Applied date and deadline | Optional valid calendar dates |
| Company type | Optional Consulting / In-house |
| Employment type | Optional Full-time / Part-time / Contractor |
| Status | Required; Saved by default; Applied / Interviewing / Offer / Rejected / Withdrawn |
| Position requirement | Optional plain text with line breaks |
| Job description | Optional plain text with line breaks |
| Required languages | Optional multi-select for languages required by the position, not the language of the posting. Allow multiple selections; leave unset if unspecified. Use checkboxes or an accessible multi-select. |

Unset optional fields stay unset. Allow duplicates and past deadlines. Do not infer applied date from status. Generate internal IDs and creation/update timestamps. Calendar dates must not shift with timezone. Before implementation choose explicit input-length limits and document/test them; do not silently truncate text.

## UI behavior

List position, company, status, and deadline. Provide Add application and status filtering. Sort by deadline ascending with undated records last; use stable ID as a tie-breaker. Open a record in the editing form.

Empty database: explain the next action and show Add application. Empty filtered results: offer Clear filter. Validate on save with field errors and preserve input on failure. Successful save returns to the list. Ask before discarding unsaved changes. Do not report success before persistence completes.

Deletion requires confirmation naming position and company. Cancel changes nothing. On storage failure, retain the visible record and offer retry. Confirmed successful deletion removes it from storage and the list.

## Data flow

```mermaid
flowchart LR
  UI[Form or list] --> PRE[Typed preload operation]
  PRE --> MAIN[Sender and payload validation]
  MAIN --> DB[(Parameterized SQLite operation)]
  DB --> RESULT[Safe success or failure]
  RESULT --> UI
```

Expose only listApplications(filter), createApplication(input), updateApplication(id,input), and deleteApplication(id). Main process owns validation, persistence, IDs, timestamps, and safe errors. No raw SQL, arbitrary filesystem paths, shell commands, or generic IPC execution exposed to UI.

## Security constraints

Renderer sandboxing and context isolation enabled; Node integration disabled. Validate IPC sender, ID, dates, enums, and text. Parameterized queries only. Render content as text, not HTML. No app-initiated network requests, URL opening, CV files, API keys, or credentials in this slice. Do not log record contents. Use fictional test data and disclose unencrypted local storage.

## Acceptance tests

* Save only required fields and verify Saved default.
* Reject whitespace-only required fields without losing input.
* Save all optional fields, restart, and compare values.
* Preserve Nhân viên đấu thầu and multiline Vietnamese content.
* Edit without duplicating the record; preserve other records.
* Filter by status; sort deadlines correctly, including blanks and ties.
* Cancel unsaved-change dismissal and deletion without mutation.
* Confirm deletion; restart and verify absence.
* Simulate write failure; retain entered data and never show false success.
* Reject malformed/unauthorized IPC without database changes.
* Display executable-looking input as inert text.
* Complete the workflow offline with no app network requests.

## Non-goals

AI extraction, CV processing, company profiles, credentials, browser navigation, reminders, sync, and submissions. Do not implement these as part of this spec.

## Handoff

Propose a plan and tests first. Implement only this slice, report ambiguities before coding, obtain approval for new dependencies or permissions, and record actual test evidence and gaps. UI appearance alone is not completion.

---
Copied from [Linear source](https://linear.app/hanhng/document/spec-001-track-a-job-application-offline-56a324c53b4a) on 2026-12-16. This is a snapshot, not an automatic synchronization.
