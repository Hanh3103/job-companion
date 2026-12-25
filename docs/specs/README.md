# Feature specifications

| Spec | Scope | Status |
| --- | --- | --- |
| [SPEC-001](001-track-application.md) | Local application CRUD, validation, status filter, and deadline ordering | Source implemented; local verification pending |
| [SPEC-002](002-application-pipeline-and-detail.md) | Pipeline board/list, saved status changes, and application detail/edit navigation | Source implemented; local verification pending |
| [SPEC-003](003-dashboard-and-application-activity.md) | Dashboard, application activity, interview scheduling, and follow-ups | Source implemented; local verification pending |
| [SPEC-004](004-pipeline-search-filter-and-sort.md) | Pipeline search, multi-filter (work mode, location, language), and sorting | Source implemented; local verification pending |
| [SPEC-005](005-base-cv-and-job-drafts.md) | Resume, target roles, per-application CV drafts, and local fit assessment (offline) | Source implemented; local verification pending |
| [SPEC-006](006-master-resume-import-pdf-sanitized.md) | Import master resume from PDF (PII-scrubbed, offline); LaTeX via copy-paste only; duplicate master detection and unused-duplicate cleanup | Source implemented; automated typecheck/tests/build passed; dependency audit and manual/local runtime verification pending |
| [SPEC-007](007-resume-stage-application-details.md) | Resume-stage details, local resume files, saved step statuses, tailoring workspace, and recording applied dates | Source implemented; local verification pending |
| [SPEC-008](008-resume-library.md) | Resume library, PDF/LaTeX master editor, reviewed text, safe reuse/removal, and application master selection | Source implemented; local verification pending |
| [SPEC-009](009-interview-application-progress.md) | Interview-stage progress, per-round preparation notes, local mock-interview practice, and saved-fact job details | Proposed (not implemented) |

The [design-reference contract](../../design/SPEC-002-003.md) explains how the supplied dashboard/pipeline and application-detail references map to these specs. SPEC-009 proposes the Interview-stage progress and mock-preparation workflow.
