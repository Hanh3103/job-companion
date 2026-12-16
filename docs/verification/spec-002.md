# SPEC-002 implementation evidence

## Scope

Source implementation for the pipeline Board/List views, stage selectors, read-only details, and guarded edit/create/delete navigation. SPEC-002 and SPEC-003 are documented; SPEC-003 has no implementation or migration in this change.

## Source review

- Reviewed relative imports and the boundary between views, presenter, model, typed client, and the existing validated update API.
- Reviewed stage changes for strict payload shape, no optimistic mutation, canonical success results, same-stage no-op, and safe failures.
- Reviewed navigation, dirty-form confirmation, delete retry/cancel, synchronous write exclusion, and the close-window guard.
- Added test source for pipeline grouping/filtering/order, status-action results/errors, and server-rendered card/detail/navigation semantics. The existing test entry imports these suites.
- No package, lockfile, SQLite schema/version, database location, backend security policy, or preload API changes.

## Not executed

No installation, environment startup, dependency scripts, type checking, tests, builds, app execution, screenshots, or runtime/visual verification. The user requested code-only work and will verify locally. Source review is not a passing test result.

## Local verification still required

1. Type check and run the existing test/build commands under the intended local runtime.
2. Open existing records, verify all six stages/counts, filter, switch Board/List, and return from details without losing the selected view/filter.
3. Save stage changes, restart, and verify persistence and unchanged non-status fields. Inject storage/IPC failures and retry. Try rapid repeated actions and close the window during a write.
4. Create/edit/cancel/delete from both views. Verify dirty-form prompts, retained input after failure, delete retry/cancel, and success-only navigation.
5. Verify keyboard focus, native status selectors, dialogs, and focus when a filtered card disappears after a successful stage change.
6. Check narrow/wide windows, horizontal board scrolling, long Vietnamese text, multiline descriptions, URLs as inert text, and forced-color/focus behavior.

The reference screenshots guide composition; no pixel-parity claim is made.
