# Code conventions

## Purpose and status

Make the code easy for a solo developer and coding agents to read, review, and maintain. These conventions apply to new and edited code. They are a development contract, not a claim that all existing code already conforms. Adopt them incrementally; perform broad refactors separately from feature changes.

## Formatting

- Use UTF-8, LF line endings, two-space indentation, and a final newline, as configured in .editorconfig.
- Use single quotes in TypeScript and double quotes for JSX attributes. Use semicolons and trailing commas in multiline structures.
- Put each statement and import on its own line. Expand conditions, callbacks, objects, and JSX when doing so improves scanning.
- Prefer early returns over deeply nested branches. Avoid nested ternary expressions; a short ternary for two simple display values is acceptable.
- Keep import groups in this order: platform/external packages, shared domain contracts, local modules, then styles. Use type-only imports for types.
- Do not hide multiple state declarations, assignments, or side effects in one line.
- No formatter or lint dependency is installed by this documentation change. EditorConfig support depends on the editor; these rules are not yet automatically enforced by CI.

## Naming

- Use domain language: Application, Position, Company, Status, Deadline, CvVersion, FitAssessment.
- Use PascalCase for React components, interfaces, types, and useful service/repository classes.
- Use camelCase for variables and functions; start operations with a verb, such as createApplication, loadApplications, and validateApplicationInput.
- Start booleans with is, has, can, or should: isSaving, hasUnsavedChanges, canDeleteApplication.
- Use handleSaveApplication for a UI event handler and createApplication for the underlying operation.
- Name hooks useApplicationForm or useApplications when extracted. Do not create hooks that merely rename one unrelated function.
- Avoid vague abbreviations such as r, p, v, rec, and fn in business logic. Short loop indexes are acceptable for simple numeric iteration.
- Preserve existing filenames unless a focused change justifies renaming them. Use PascalCase.tsx for new component files and descriptive camelCase.ts for non-component modules.

## Layer responsibilities

| Layer | Owns | Must not own |
| --- | --- | --- |
| React components | Presentation, labels, accessibility, user interaction | SQL, filesystem access, secrets, raw IPC |
| Presenters (React hooks) | Form state, loading/error transitions, user intent | JSX layout, Electron privileges, or storage internals |
| Preload bridge | Narrow typed methods | Generic execution or arbitrary IPC channels |
| Main IPC handlers | Sender validation, payload validation, safe response mapping | Screen layout or exposing database details |
| Application services | Domain rules and workflow coordination when needed | React state and presentation |
| Repositories | Parameterized queries, persistence, record mapping | UI behavior or provider prompts |
| Shared modules | Domain types, schemas, result contracts | Node-only APIs imported into the renderer |

Do not add a service layer for every trivial function. Extract a service when domain rules or orchestration justify it. Separate presentation from privileged code even in a small prototype.

## TypeScript

- Keep strict checking enabled. Use unknown at untrusted boundaries and validate before use.
- Reuse schema-derived types rather than maintaining competing copies of a payload shape.
- Prefer explicit return types for exported functions and cross-layer APIs.
- Avoid any, non-null assertions, and type assertions used to silence an actual mismatch. When an assertion is unavoidable, explain the validated invariant.
- Use discriminated unions such as Result<T> for expected cross-process failures.
- Model absent optional values consistently. The current application contract uses empty strings for unset form fields; do not mix null, undefined, and empty string arbitrarily.
- Do not convert a calendar date into a different day through timezone conversion.

## React

- Prefer function components and composition. Classes are not required for domain records or UI components.
- Give components one clear purpose. Split list, form, dialogs, and orchestration when a component becomes difficult to scan or change.
- Keep large component declarations and async workflows outside the JSX markup. Do not define reusable component types inside a rendering function.
- Use controlled inputs and immutable state updates. Never mutate state arrays or objects in place.
- Handle loading, empty, success, validation failure, and storage failure explicitly.
- Prefer named handlers over long inline JSX callbacks. Tiny local callbacks are acceptable when immediately understandable.
- Extract a reducer when interdependent UI transitions become hard to reason about; do not introduce a state library by default.
- Effects must represent synchronization and include necessary cleanup. Never use an effect to conceal business logic that belongs in an explicit action.

## Readability example

Prefer this shape to a compressed save handler:

```typescript
async function handleSaveApplication(): Promise<void> {
  const validation = applicationInput.safeParse(formValues);

  if (!validation.success) {
    showValidationErrors(validation.error);
    return;
  }

  setIsSaving(true);

  try {
    const result = await applicationClient.create(validation.data);

    if (!result.ok) {
      setSaveError(result.message);
      return;
    }

    onApplicationSaved(result.data);
  } catch {
    setSaveError('Could not save. Your input is retained. Retry saving.');
  } finally {
    setIsSaving(false);
  }
}
```

This is an illustrative shape, not a standalone component; helpers and state are supplied by the calling UI. Update the handler for create versus update rather than copying it unchanged.

## Errors and user-facing behavior

- Validate at both the form and trusted main-process boundary. UI validation is not a security control by itself.
- Keep expected validation, not-found, denied, and storage outcomes distinguishable.
- Always clear busy state in finally. Prevent duplicate writes while a request is in progress.
- Keep entered values and existing saved data intact on failure. Report success only after persistence succeeds.
- Show plain-language errors and a next action. Never display stack traces, database paths, SQL, secrets, or CV content in errors.
- Never catch and silently ignore a failure. Diagnostics must not include personal payloads.

## UI and accessibility

- Reuse CSS custom properties in src/renderer/tokens.css and the shared design system. Avoid feature-specific hardcoded palette values and inline styles.
- Keep status text visible; do not communicate state by color alone.
- Use semantic labels and controls, keyboard-visible focus, accessible dialogs, and error associations.
- Support long Vietnamese text, diacritics, and resizing without clipping content.
- Keep fonts, icons, scripts, and styles local at runtime. Do not add a CDN to imitate a mockup.
- New shared component variants belong in the design contract; do not invent a different button/form language per screen.

## Data and security

- Use parameterized SQL and validate IPC sender, operation, and payload.
- Preserve context isolation and renderer sandboxing; keep Node integration disabled.
- No arbitrary filesystem/SQL/shell APIs exposed to React. No automatic application submission or model-controlled privileged tools.
- Treat LaTeX, PDFs, job text, and AI output as untrusted input. No LaTeX execution and no raw HTML injection.
- Use fictional fixtures; never commit real CVs, keys, databases, backups, or environment secrets.
- Review dependency and lockfile changes. Never use a forced upgrade or global script approval to make a build pass.

## Tests and review

- Name tests by observable behavior: rejectsWhitespaceOnlyPosition, or a natural-language equivalent.
- Structure tests as arrange, act, assert, with deterministic fictional data and explicit cleanup.
- Cover the failure paths and boundary cases of changed behavior, not only the happy path.
- Keep refactors behavior-preserving and reviewable; do not mix an architectural rewrite with a palette change.
- Use focused commit messages such as fix: retain form values after save failure or refactor: extract application list component.
- Record checks actually run, checks not run, and unresolved risks. The user's instruction not to execute code takes precedence over routine verification steps.

## Feature organization

Follow the implemented [feature architecture](feature-architecture.md). Keep views, presenters, and the typed client inside each renderer feature; keep handlers, services, and repository implementations inside the corresponding main-process feature. Shared UI and contracts must remain feature-neutral. Use one responsibility per file, not one function per file. Prefer composition and interfaces over inheritance. Do not create empty folders for future features.

## Related contracts

- [Architecture](architecture.md)
- [Security](security.md)
- [Development workflow](CONTRIBUTING.md)
- [Shared design system](../design/DESIGN.md)
- [SPEC-001](specs/001-track-application.md)
