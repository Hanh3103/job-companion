# SPEC-004 — Pipeline search, multi-filter, and sorting

Status: Implemented in source; local verification pending.

## Outcome

Help users locate saved applications quickly in both Board and List views using instant local search, multi-attribute filters over existing application fields, and selectable sort orders, without adding unsupported metrics, network permissions, or database changes.

## Scope

### Search and filtering

- **Search**: Case-insensitive substring search across `company`, `position`, and `location`. Leading and trailing whitespace is ignored; an empty or whitespace-only query matches all applications.
- **Status filter**: Retain the existing `All` and six contract statuses (`Wishlist`, `Applied`, `Interviewing`, `Offer`, `Rejected`, `Withdrawn`).
- **Work mode filter**: `All`, `Remote`, `Onsite`, `Hybrid`.
- **Location scope filter**: `All`, `Domestic`, `Overseas`.
- **Language filter**: `All`, `Vietnamese`, `English`, `Japanese`, `Other`.
- **Combining filters**: All active filters and the search query combine with logical AND.
- **Resetting**: Provide a `Clear filters` action whenever search or any non-default filter is active.

### Sorting

Offer four explicit sort orders applied both to the List view and within each Board column:

1. **Deadline (earliest first)** (`deadline-asc`, default): Ascending `deadline` (`YYYY-MM-DD`), blank deadlines last, `id` ascending tie-breaker.
2. **Recently updated** (`updated-desc`): Descending `updatedAt`, `id` ascending tie-breaker.
3. **Applied date (newest first)** (`applied-desc`): Descending `appliedDate` (`YYYY-MM-DD`), blank dates last, `id` ascending tie-breaker.
4. **Company (A–Z)** (`company-asc`): Locale-aware ascending `company`, then `position` ascending, then `id` ascending tie-breaker.

### State and empty views

- Keep active search, filters, sort order, and Board/List view in session state while navigating between Pipeline, Details, and Form.
- Navigating from a Dashboard stage summary sets the corresponding `Status` filter and clears other search/filter criteria so the selected stage records are visible.
- Distinguish an empty dataset (`No applications yet. Add your first application.`) from an empty filtered/searched result (`No applications match the current search or filters.`), and offer `Clear filters` in the latter case.
- On app restart, default to empty search, `All` filters, `Deadline (earliest first)`, and `Board` view.

## Architecture and security

Follow [the feature-based MVP architecture](../feature-architecture.md). Pure search, filtering, and sorting live in `applicationPipeline.ts`; toolbar/filter state lives in `useApplicationsPresenter.ts`; controls render in `PipelineToolbar.tsx`. No new IPC channels, database migrations, dependencies, or network destinations are introduced.

## Out of scope

Saved filter presets, compensation/salary filters, match/ATS scores, AI tags, bulk selection/updates, and custom stages remain out of scope.
