# SPEC-007 · Resume-stage application details

Status: source implemented; local verification pending.
Branch: feat/spec-007-resume-stage-details.

## SPEC-008 integration

SPEC-008 supersedes the profile-global master selection described below. The current screen selects a named library master per application; Auto master status follows that link, and fit/copy uses only its saved reviewed text. Master files are managed in the library, while tailored uploads remain application-owned. Upload versions protect replacement/removal/copy. Saved manual statuses, drafts, applied dates, and activity remain unchanged by selection. Schema seven is current; the demo guard/reset includes library sources and links. Older schema-six builds cannot open an upgraded profile.

The file/global-master and version-six passages below describe SPEC-007's original baseline; SPEC-008 defines the current master-selection behavior.

## Outcome and entry

Double-click a Resume-stage application in the pipeline, or activate its accessible title button, to open the dedicated resume preparation screen. Dashboard and application-selector entry use the same route. Other stages retain their existing details and CV draft screen. Back, edit, delete, application switching, unsaved-change confirmation, and activity planning remain available.

The reference screenshot defines the visual arrangement, not example records or calculated results. The header shows the saved position, company, stage, deadline, offline indicator, and application selector. There are no invented salaries, experience levels, fit percentages, employer facts, or prior events.

## Screen

1. Application progress uses four cards for master resume, fit assessment, tailored file, and recording an application.
2. The workspace switches between tailored resume upload and fit assessment. Both sections remain mounted. A locally derived tailoring checklist and a native-file-picker upload area sit side by side on wide screens and stack on narrow screens.
3. The optional existing text draft editor remains mounted below the workspace. Its existing save, delete, validation, and dirty guards are retained through a shared controlled presenter.
4. Job details show saved description, requirements, location/work mode, employment/company type, source, inert application URL, location category, required languages, applied date, and saved date. Unsupported salary and experience fields are not fabricated.
5. Activity and planning follow the new screen. Saving an applied date refreshes its timeline without remounting its editor.

## Visual icons

Use the shared local SVG Icon component for consistent rounded stroke icons. Progress cards, file/upload/replace actions, assessment and workspace controls, checklist, job-detail headings, location, header metadata, and sidebar navigation use the same visual language. The upload area has a larger accent-colored emblem; compact actions use 16–20 px icons. Icons inherit existing theme colors and disabled button styling; there are no external icon fonts, network requests, or new dependencies.

Icons are decorative, aria-hidden, non-focusable, and always accompany existing text labels. Do not replace status text, navigation labels, or action names with icon-only controls. Local verification should check contrast, wrapping at 360 px, keyboard focus, native high-contrast mode, and both enabled and disabled actions. Icon updates do not change storage, file selection, assessment, or application-recording behavior.

## Step statuses and HTML reference alignment

The supplied pasted.html is the visual reference for a compact header, cream surfaces, crimson actions, colored native status pills, underlined tabs, the 5/7 tailoring split, and posting metadata. Keep local SVG icons and the existing local/system font stack. Do not import its CDN scripts/fonts, direct-DOM demo handlers, sample records, hard-coded percentages, or simulated AI feedback. Interview-specific controls remain outside this Resume-stage spec.

Each card has a labeled native dropdown saved separately for each application.

| Step | Manual choices |
| --- | --- |
| Master resume | Not selected, Selected, Passed, Failed |
| Fit assessment | Not started, Assessed, Passed, Failed |
| Tailored resume | Not started, In progress, Uploaded, Passed, Failed |
| Apply resume | Not applied, Applied, Passed, Failed |

Each dropdown also has an Auto option showing its current workflow-derived value. Auto clears that step's manual override. Without an override, master follows available master text/file, fit follows the current visit's actual assessment, tailored follows the saved file, and apply follows the saved applied date. Assessment results remain transient; an automatic Assessed label resets on a new visit unless a new assessment is run. Explicit manual labels persist across visits.

Selected, Uploaded, and Passed use green; Failed uses red; Assessed and Applied use yellow; In progress uses peach; unstarted/not-applied labels use neutral colors. Readable labels accompany every color.

Manual labels do not upload files, run assessments, populate scores, record applied dates, submit resumes, move pipeline stages, or change interview records. Actual actions still depend on real saved files, text, and dates.

Changes autosave through validated trusted IPC. A failed save retains the selection with retry or reload-saved controls and participates in navigation/window-close dirty guards. Saving blocks conflicting actions. Focus returns to the originating dropdown only if the user has not moved elsewhere. Read failures show an unavailable state rather than guessed saved labels.

Workspace tabs use tablist/tab/tabpanel semantics, Arrow Left/Right and Home/End navigation, roving focus, and mounted contents. The optional text editor, activity planning, and global navigation remain available.

## Resume files and local assessment

There is one current master file for the profile and one current tailored file per application. Choose or replace PDF, DOC, or DOCX using the native picker. The app copies bounded bytes into its own SQLite database; no renderer-provided filesystem path is accepted or returned. Cancelling preserves the existing file. Failed replacement leaves both old metadata and old bytes intact. Files persist across reopen. No file is executed, rendered, parsed, sent to a provider, or uploaded to an employer.

The maximum is 8 MiB per file. The main process checks a strict destination, trusted sender before and after asynchronous I/O, regular-file status, bounded descriptor reads, extension, and matching leading bytes. These are intake checks, not full document validation or antivirus scanning. DOCX acceptance checks the ZIP header without decompressing it. Only name, byte count, and save time cross to the renderer.

The saved master text and uploaded master file are separate. Edit master text through the existing Resume page. Uploading a file does not extract or replace text. SPEC-006 PDF text extraction and sanitization remain proposed. Multiple named master resumes, file preview/export, drag-and-drop paths, and automatic parsing are outside this spec.

Fit assessment uses the existing offline keyword matcher against saved master text and saved job text. Results are labeled local keyword overlap, never AI or hiring probability. Insufficient text has an explicit state. No score appears until the user assesses fit. Matched and missing term lists show at most 20 each. Checklist suggestions ask users to review missing terms and add truthful evidence only. Checklist ticks and assessment results last for this screen visit, not across navigation or restart.

## Record as applied

The user submits the resume outside the app, then chooses Record as applied and confirms an applied date. A saved tailored file is required. An existing applied date is shown as Applied and disables duplicate recording. This action updates the existing applied-date field through validated application services and retains the Resume stage. The app does not submit files, open a recruitment site, send messages, or infer Interview status.

Changed date input participates in navigation/window-close dirty guards. Saving and file selection block conflicting actions; an unsaved text draft or activity edit must be resolved before recording. Failed saves retain the date and provide retry/cancel. Already-applied records can be corrected through Edit application.

~~~mermaid
flowchart LR
  Pipeline[Pipeline Resume application] --> Details[Resume-stage details]
  Details --> Files[Local master and tailored files]
  Details --> Fit[Optional saved-text keyword assessment]
  Details --> Job[Saved job details]
  Files --> External[User submits outside the app]
  External --> Confirm[Confirm applied date]
  Confirm --> Saved[Save date and audit event, retain Resume stage]
~~~

## Storage and compatibility

Schema version five adds resume_files; version six adds resume_progress for manual tracking overrides. Master bytes are profile-scoped; tailored rows reference applications with cascading deletion. A single upsert replaces bytes and metadata atomically. Existing application JSON, timestamps, audit history, interviews, notes, and text resumes are not rewritten by this migration. No new dependency is required.

Back up the normal profile before local verification. Prefer launching with npm start -- --demo first. Versions supporting only schema four or five cannot reopen a database upgraded to six; switching Git branches does not downgrade the database. Return to a compatible app version or restore a pre-upgrade backup, never manually lower user_version.

The feature branch includes the earlier Demo mode commit but does not change main. The demo schema guard accepts version six, reset removes master and tailored file bytes plus saved tracking statuses in its existing atomic transaction, and normal-profile separation remains unchanged. One freshly seeded Resume example has no applied date so the recording flow can be tried; existing demo edits remain unchanged until explicit reset.

## Acceptance and local verification

- Resume cards open this screen through double-click and keyboard-accessible title activation. Other stages are unchanged.
- All displayed facts come from the selected saved application; switching applications preserves the existing dirty-change confirmation.
- Loading, empty, failure, cancellation, successful upload, replacement, and reload states are distinct. Test native pickers on the target OS, including slow filesystems and app closure during selection/read.
- Verify exact file headers, oversized/empty inputs, invalid destinations, stale/untrusted frames, missing applications, atomic replacement, reopen persistence, application-delete cascades, and master-file retention.
- Verify version-four migration preserves real existing rows and a backup can be restored. Demo reset/rollback must cover both file slots without altering normal records.
- Verify local fit labels and missing-text behavior, checklist visit lifetime, saved-job details, and no invented AI or salary information.
- Verify date confirmation, cancellation, errors, repeated clicks, audit refresh, and dirty guards for text, activity, and changed confirmation dates.
- Verify layout at 360 px, stacked layouts, scrolling, filename wrapping, keyboard focus, screen-reader labels, and the persistent Demo indicator.

Regression source also covers per-step choices, clearing back to Auto, status persistence/isolation, failed writes, cascades, schema-five-to-six preservation, and demo reset/rollback. Local checks must cover retry/reload, navigation/native-close guards, keyboard focus, tab navigation, and 360 px wrapping.

Regression-test source is included. No installation, test, type check, build, or app launch was performed during implementation. Native picker behavior, layout, and all runtime acceptance checks require local verification.
