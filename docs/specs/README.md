# Feature specifications

The table distinguishes source-implemented features from proposed work. Dated automated results are not verification of the current revision.

| Spec | Scope | Status |
| --- | --- | --- |
| [SPEC-001](001-track-application.md) | Local application CRUD, validation, status filter, and deadline ordering | Source implemented; local verification pending |
| [SPEC-002](002-application-pipeline-and-detail.md) | Pipeline board/list, saved status changes, and application detail/edit navigation | Source implemented; local verification pending |
| [SPEC-003](003-dashboard-and-application-activity.md) | Dashboard, application activity, interview scheduling, and follow-ups | Source implemented; local verification pending |
| [SPEC-004](004-pipeline-search-filter-and-sort.md) | Pipeline search, multi-filter (work mode, location, language), and sorting | Source implemented; local verification pending |
| [SPEC-005](005-base-cv-and-job-drafts.md) | Reviewed resume text, per-application CV drafts, and local fit assessment (offline) | Source implemented; local verification pending |
| [SPEC-006](006-master-resume-import-pdf-sanitized.md) | Offline PDF text import with best-effort redaction, manual LaTeX paste, and duplicate master detection and unused-duplicate cleanup | Source implemented; [Dec 24 automated typecheck, tests, and build passed](../verification/spec-006.md#automated-verification-update--dec-24-2026); dependency audit and manual/runtime verification pending |
| [SPEC-007](007-resume-stage-application-details.md) | Resume-stage details, local resume files, saved step statuses, tailoring workspace, and recording applied dates | Source implemented; local verification pending |
| [SPEC-008](008-resume-library.md) | Resume library, PDF/LaTeX master editor, reviewed text, safe reuse/removal, and application master selection | Source implemented; local verification pending |
| [SPEC-009](009-interview-application-progress.md) | Interview-stage progress and preparation; proposed appointment-row and AI answer-tailoring extension | Baseline source implemented; local verification pending; extension proposed, depends on SPEC-010/012 |
| [SPEC-010](010-ai-integration-foundation.md) | AI Models & Keys settings, cloud/local configurations with one active model, protected credentials, explicit tests/discovery, and shared consent boundaries | Proposed; not implemented |
| [SPEC-011](011-ai-fit-assessment.md) | Opt-in AI fit assessment with overall/category estimates, evidence-backed strengths, and gaps in a responsive three-panel layout | Proposed; not implemented; depends on SPEC-010 |
| [SPEC-012](012-question-bank.md) | Question Bank screen, reusable master answers, shared application variants, and optional framework-based AI tailoring | Proposed; not implemented; AI depends on SPEC-010 |
| [SPEC-013](013-work-situations.md) | Work Situations catalog, local saved playbooks, personal scenarios, and consented AI response drafting with a detailed design contract | Proposed; not implemented; AI depends on SPEC-010 |
| [SPEC-014](014-rejected-stage-review.md) | Rejected-stage evidence, feedback, per-rejection reflection, retained history, and confirmed reopening, with a detailed design contract | Proposed; not implemented; offline, no AI dependency |
| [SPEC-015](015-work-journal.md) | Daily journal, weekly promotion evidence, position history, saved custom-period reviews, PDF export, and optional consented AI drafting | Proposed; not implemented; manual workflows offline, AI depends on SPEC-010 |

The [design-reference contract](../../design/SPEC-002-003.md) explains how the supplied dashboard, pipeline, and application-detail references map to the specs. The [database migration guide](../database-migrations.md#version-eleven-remove-the-legacy-base_cv-slot) explains how schema versions eight and eleven reconcile the Resume library and Interview schemas and remove the retired legacy `base_cv` slot.
