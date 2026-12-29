# SPEC-014 design reference contract

Status: Proposed design; not implemented or pixel-verified.

## Reference and precedence

This contract accompanies [SPEC-014](../docs/specs/014-rejected-stage-review.md), based on the supplied [521-line Rejected-stage HTML](https://uploads.linear.app/84070db9-ffe2-4859-abc6-fb5c7801bda6/443e1df1-a413-4c46-ac80-eedcc8f770c8/90714cf5-e363-49f0-a895-6ff1c96c3dfc). Values below are extracted from source classes and tokens, not measured browser rendering. Tailwind-default interpretations are identified explicitly.

Preserve Job Companion identity, [DESIGN.md](DESIGN.md), shared `src/renderer/tokens.css`, locally available fonts/fallbacks, local icons, and existing desktop navigation. Do not embed the HTML, add its remote scripts/fonts, import CareereLift branding, or substitute fictional records. Functional truth, state transitions, provenance, and save semantics in SPEC-014 override the prototype's in-memory shortcuts.

## Overall geometry and breakpoints

The source is a contextual full-width application screen, not a sidebar-plus-list workspace. Header → optional inline banner → vertically stacked content cards is the required reading order. Reuse the app's established contextual-detail shell; do not introduce a second permanent sidebar or hide existing application actions merely because the mockup omits them.

| Region | Exact source geometry | Target requirement / explicit adaptation |
| --- | --- | --- |
| Body | Flex column; minimum height 1024px | Use existing viewport-filling shell, normal vertical page scrolling; do not impose 1024px minimum on short windows. `min-h-screen` appears only in source metadata, not applied CSS. |
| Header | Full width, white/lowest surface, 1px bottom outline; 20px horizontal/12px vertical padding; wrapping space-between flex with 12px gap | Preserve hierarchy, insets and wrapping. No fixed height or sticky behavior is implied. |
| Banner | Full width below header; 20px horizontal/8px vertical padding; 12px outer gap, 8px icon/text gap | In-flow dismissible feedback, not a floating toast. Hidden banner consumes no space. |
| Main | Full width, centered, maximum 1440px; 20px side/16px vertical padding; 16px between sections | Treat 1440px as border-box including padding, yielding 1400px content before card insets at the cap. Header/banner are not capped by this main width. |
| Main sections | White, 1px outline-variant border, 12px radius, 16px padding | Content-driven height, no clipped long text or fixed card height. |
| Progress card | Vertical stack, 12px gaps; wrapping heading/control row with 12px gap | Keep heading/badge/explainer separate from control group; controls may wrap beneath. |
| Timeline | 8px above tiles after top border; 12px gap; source one column then four at `md` | Use one column below 680px, two from 680px to below 1024px, four at/above 1024px. This is an intentional adaptation from source's default `md` = 768px jump directly to four, which crowds labels. Order stays Resume, HR, Behavioral, Technical. |
| Feedback/reflection | One column then 12 equal tracks at source `lg`, spanning 5 and 7; 24px gap | At/above 1024px retain a 12-track grid with spans 5/7; below, feedback then reflection. A multi-track span includes internal gutters, so this is not exactly a standalone 5fr/7fr split after one gap. |
| Job body | One column then 12 equal tracks at source `lg`, spanning 7 and 5; 16px gap | At/above 1024px retain 12 equal tracks with summary/requirements spanning 7 and metadata 5, including internal gutters. Below, stack in that order. |
| Posting metadata | One column then two at source `sm`; 8px gap | Preserve default-threshold interpretation: two at/above 640px when the containing panel has room; one below. Allow container-driven stacking sooner if text collides. |

Default source breakpoints are interpreted as sm 640px, md 768px, lg 1024px at Tailwind's normal defaults; the source defines no custom breakpoint values. The target timeline's 680/1024 behavior above is not claimed to be in the HTML. At 360px, use 12px outer insets below 480px as an explicit adaptation, stack header/control groups, and let labels/actions/status badges wrap. No horizontal scrolling or forced single-line long titles/filenames.

No extra timeline connectors, progress bars, animations, draggable dividers, nested fixed-height scroll panes, or automatic scrolling are specified by the reference. Use document flow. Dialogs, when needed, scroll internally within the viewport.

## Palette, spacing, borders, and motion

Use existing semantic CSS variables, not another theme or repeated feature-specific hex palette.

| Visual role | Token/value | Placement |
| --- | --- | --- |
| Page | surface `#FAF9F5` | Main background |
| Panel/header | surface-container-lowest `#FFFFFF` | Main sections, header, passed checkpoint |
| Subtle fill | surface-container-low `#F5F2EB` | Note/resume/metadata insets, reflection, neutral checkpoint |
| Neutral badge | surface-container `#EFECE2` | Unknown/not-reached secondary metadata |
| Main/supporting text | on-surface `#1C1B18`; on-surface-variant `#4B463F` | Titles/values versus helpers/dates/labels |
| Borders | outline-variant `#CEC8BA`, 1px | Sections, fields, dividers, neutral tiles |
| Primary action | primary `#8B2626`, on-primary white; hover primary-container `#65080F` | Save reflection and explicit save actions |
| Passed | secondary `#486C2F`; success-container `#D2FEB0` / on-success-container `#173801` | Check icon and Passed pill, only with actual evidence |
| Rejected | error `#BA1A1A`; error-container `#FFDAD6` / on-error-container `#690005` | Rejected pills, current rejected checkpoint outline/icon |
| Reason emphasis | warning-container `#F1E5A1` / on-warning-container `#3B2600` | Known recorded reason label, not a guessed diagnosis |
| Optional provenance chip | secondary-container `#D2FEB0` / on-secondary-container `#173801` | Only actual supported metadata, not fabricated salary |

Rejected-here tile fill is error-container at 25% opacity over the white card, not a 25%-opacity whole card/text. Keep foregrounds at full opacity and verify contrast. Unknown/Skipped/Not reached use neutral treatments with distinct readable text/icons, not success or error colors implying outcomes.

Spacing tokens are 4/8/12/16/24px, 20px page margin, 32px section token (not used as the main section gap here). Source `gap-0.5`/`py-0.5` mean 2px, `gap-1`/`pt-1`/`p-1` mean 4px, and `pl-5` means 20px at normal defaults. Radii are 8px on controls/inset cards/tiles/textarea, 12px main cards, full radius on pills; 6px/16px tokens exist but are not the dominant shell here.

Source buttons apply transition-colors and the 120ms state duration, but do not apply the custom easing utility; normal Tailwind default easing is cubic-bezier(0.4, 0, 0.2, 1). The target may use the app's shared 120ms ease-out treatment as an intentional consistency adaptation, not an exact source claim. Defined enter/exit tokens are not evidence of implemented dialog animations. Respect reduced motion and high-contrast/forced-colors modes. Status is never conveyed by color alone.

## Typography and icon inventory

The first source configuration names Plus Jakarta Sans / Be Vietnam Pro / Fragment Mono. A later override actually names Mulish for heading/title, Radio Canada Big for body/label, and Source Code Pro for mono. Preserve Job Companion's existing local fonts/fallbacks instead of loading either CDN font set. Match the following metrics and hierarchy.

| Role | Size / line-height / weight | Tracking | Usage |
| --- | --- | --- | --- |
| headline-md | 18 / 26px / 600 | −0.2px | Position h1 |
| title-md | 15 / 22px / 600 | 0 | Section headings |
| body-md | 14 / 21px / 400 | 0 | Recruiter feedback, reflection textarea, role summary |
| body-sm | 13 / 19px / 400 | 0 | Header metadata, selects, descriptions, requirements, posting values |
| label-lg | 14 / 20px / 600 | 0 | Pipeline and Save reflection labels; tile names/Posting metadata use heading family with these metrics |
| label-md | 12 / 16px / 600 | +0.1px | Status/stage badges, labels, small actions, reason/metadata pills |
| label-sm | 11 / 15px / 500 | +0.2px | Tile status/date, Resume submitted label, metadata terms |

The rejected date remains body-sm-sized in a label-family strong element; it has no separate 14/15px token. Tile dates explicitly use the body family at label-sm metrics. Source also defines 24/32/700 headline-lg and 12/18 mono-sm, but neither is needed as a prominent element here. Preserve multiline content; do not introduce monospace reflection text or relaxed line height absent from this source.

Use local SVG/icon primitives with equivalent meaning. Exact source icon sizes: 18px Pipeline arrow, banner success icon, checkpoint state icons, Save reflection icon; 16px banner dismiss and reopen undo; 14px header Rejected cancel and Rejected-at flag. Job metadata pills have no icons in the source. Decorative icons are hidden from assistive technology; icon-only dismiss/close controls need explicit accessible names. A new edit-details action may use a 16px local edit icon, explicitly an addition.

## Contextual header and feedback banner

Left group is Pipeline button then position/status/company/date context, 12px apart. Pipeline is a neutral bordered button, 8px radius, 12px horizontal/4px vertical padding, 4px icon/text gap, label-lg text. It is a working guarded navigation action, not the prototype's unhandled button.

Position h1 and red **Rejected** pill wrap with 8px gap. Pill has 8px horizontal/2px vertical padding, full radius, 4px icon/text gap, label-md text. Below, company, **Rejected on:** plus actual date or **Not recorded**, and offline helper use body-sm with 12px gaps and tabular date numerals. Exact source helper is **· Offline desktop mode**; the target may omit the leading separator when layout already provides separation. Do not imply that offline copy permits remote fonts/scripts.

Application selector sits opposite when space permits, in a label/control row with 8px gap. Exact label is **Application**. It uses white fill, 1px outline, 8px radius, 8px horizontal/4px vertical padding, body-sm. Native select affordance may add platform-specific inset; do not claim pixel-identical control heights. Long option labels remain understandable, and selected IDs never come from display strings.

The banner is hidden initially. Source has a green success-only role=status banner and dismiss button named **Dismiss notification**. Target adds safe error/conflict/information variants with matching semantic colors; errors are not green. Report only confirmed effects. Scope banners to the current application/operation and clear stale success on confirmed application navigation. Do not auto-dismiss critical errors. Save/reopen/metadata messages must say what actually persisted, without inserting raw content or paths.

## Application progress card

Header order is **Application progress**, rejected-at pill, then supporting text. Exact source explainer is **See exactly which stage ended the application and review what was completed beforehand.** Target copy is **Review the recorded rejection checkpoint and available application history.** Add **Only recorded outcomes are shown; missing evidence stays unknown** for incomplete data. Do not retain an exactness claim beside Rejected at: Not recorded.

The pill uses red error-container styling, flag icon 14px, label-md, 8px horizontal/2px vertical padding, 4px gap. Target copy always uses the full selected checkpoint label, e.g. **Rejected at: Resume screening**, including **Rejected at: Not recorded**. This intentionally resolves the source discrepancy where JS replaces Resume screening with Resume.

Controls use wrapping flex, 8px gaps: **Rejected at stage** label/select, added **Edit rejection details**, then **Reopen to Backlog**. The label/select gap is 4px. Select uses standard white field styling and exact options **Not recorded**, **Resume screening**, **1. HR interview**, **2. Behavioral interview**, **3. Technical interview**. New Edit rejection details is a neutral outlined small action using the same 12px horizontal/4px vertical padding and label-md metrics as Reopen. Reopen uses a 16px undo icon and 4px icon gap. No automatic saved-state claim on native select change.

Pending metadata changes show a visible saving/pending state while the timeline stays at confirmed facts. Failed changes show Retry/Reload saved without discarding reflection. Conflicting writes disable duplicate confirmation actions, not the ability to read existing data. The added editor and confirmation states are explicit product requirements missing from the source.

## Checkpoint tiles

Tile shell is 8px radius, 1px border, 12px padding, vertical flex with 8px gaps and content-driven height. Top row contains local state icon at 18px, 4px gap, checkpoint title in heading-family label-lg, and trailing status pill. Bottom row has 4px top padding, supporting description and actual outcome date, 8px gap. Date uses tabular numerals. Wrap top/bottom groups at small tile widths; a nonshrinking status pill is not permission to overflow the grid.

| Checkpoint | Tile title | Description |
| --- | --- | --- |
| resume | Resume | CV review & fit check |
| hr | 1. HR | Recruiter screen |
| behavioral | 2. Behavioral | Team & culture fit |
| technical | 3. Technical | Architecture & coding |

| State | Fill/border | Icon and status pill |
| --- | --- | --- |
| Passed, explicitly recorded | White / neutral outline | Secondary check; green success-container **Passed** pill |
| Rejected here | 25%-opacity error-container over white / error outline | Error cancel; error-container **Rejected here** pill |
| Not reached, explicitly recorded | Low surface / neutral outline | Muted unchecked circle; neutral **Not reached** pill |
| Outcome not recorded | Low surface / neutral outline | Muted unknown/help icon; neutral **Outcome not recorded** pill |
| Skipped, explicitly recorded | Low surface / neutral outline | Neutral skip icon; neutral **Skipped** pill |

Pills use 8px horizontal/2px vertical padding, full radius, label-sm. Unknown and Skipped are necessary target additions, not source states. The source inferred Passed before and Not reached after the rejection index; target must not. Dates are independent recorded facts, not generated from selected stage. An em dash has accessible **Date not recorded** supporting text. Cards are noninteractive read-only summaries, not buttons or progressbar controls.

## Feedback and reflection section

Outer card is a 12-equal-track grid with 24px gap and desktop spans 5/7, feedback left then reflection right when stacked. Each column uses 12px vertical gaps. Retain the multi-track gutters rather than assuming an identical standalone 5fr/7fr ratio.

Left header is **Rejection Feedback** and optional reason pill, separated by 8px. Pill has 8px horizontal/2px vertical padding, label-md, full radius, warning colors only for an actual recorded label. If unknown, show **No reason recorded** neutrally. No predefined Domain experience/Domain mismatch default.

Feedback inset has low-surface fill, 8px radius, 1px outline, 12px padding, 8px gap. Label is **Recruiter / interviewer note**, label-md muted; note is body-md plain text preserving lines. Add user-recorded provenance helper and the genuine empty message from the feature spec.

Resume inset matches shell/padding, with wrapping space-between groups and 12px gap. Left label **Resume submitted** is label-sm muted; recorded display filename/reference is body-sm, 2px below, wrapping anywhere as needed. Do not expose paths or add an unapproved Open link. Right source fixture chip is `% fit`, 12px horizontal/4px vertical padding, neutral surface-container, full radius, label-md, tabular numerals. Target has **No saved assessment** without a percentage until a compatible real historical result exists; if future supported, include method/date/version provenance and never imply hiring probability. Allow the helper/chip to wrap below the filename.

Right header is **Lessons Learned & Next Time**, with **Saved locally for future roles** helper in body-sm. Wrap with 8px gap, not an unbreakable row. Add actual saved/unsaved status nearby so the helper cannot be mistaken for a successful save.

Reflection label is **What to adjust before applying again**, label-md. Textarea is 6 rows initially, width 100%, 8px radius, 1px outline, low-surface fill, 12px horizontal/8px vertical padding, body-md 14/21px. Focus changes background to white and uses the shared secondary focus treatment. Permit vertical resize without horizontal overflow. Empty editor remains empty; no lesson is prefilled from the fixture or generated automatically.

Save row is end-aligned with 8px gap. **Save reflection** is primary-filled, white label-lg, 16px horizontal/8px vertical padding, 8px icon gap, 18px save icon, 8px radius, primary-container hover. Show saving/failed/conflict state with explicit scope. Metadata saves and rerenders never wipe unsaved reflection.

## Job details card

Card shell is white/12px radius/1px border/16px padding with 12px gaps. Header is wrapping space-between with 12px gap, 8px bottom padding and divider. It contains **Job details** and the source subtitle **Compare the original requirements against the stage where the application was rejected.** Target subtitle is **Review saved job details alongside the recorded rejection stage**. Always label rejection-time saved-context snapshot versus current saved fallback; neither proves possession of the original posting.

Right header group has 8px gap. Location pill is neutral surface-container; optional source salary pill is secondary-container green. Both use 8px horizontal/2px vertical padding, label-md, full radius, 4px internal gap and tabular numeric styling where relevant. Salary is unsupported by the baseline and must be omitted, not rendered as a fake range or a disabled working-looking chip. Location/work mode come only from actual saved fields.

Body uses 12 equal desktop tracks with spans 7/5 and 16px gutters. Left stack has **Role summary** then **Key requirements**, 12px apart. Summary label is muted label-md with 4px gap to body-md prose. Requirements label is muted label-md with 4px gap. Source requirements are body-sm bullets, 4px row gaps and 20px left indentation. Target uses bullets only for actually structured items; freeform saved text keeps its paragraph/newline structure and is not parsed into invented requirements.

Right inset uses low surface, 8px radius, outline, 12px padding, 8px gaps. **Posting metadata** uses heading-family label-lg. Definition list uses 8px gaps, label-sm muted terms and body-sm values 2px below. Source terms in order are **Employment type**, **Experience level**, **Source**, **Applied date**. Target retains truthful supported values, shows **Experience level: Not recorded** or omits that unsupported row accessibly, and can use existing detail rows for company type, required languages, submission route/inert URL, location category, and saved date without inventing fields. Do not label a generic route as a named website.

Supported empty optional values use **Not specified**. Uncaptured historical values use **Not captured in rejection snapshot**. Long data wraps; no remote job lookup or URL opening. A historical/current provenance label is more important than preserving a misleading prototype subtitle.

## Added confirmations and metadata dialog

These dialogs are required target adaptations; none is implemented in the supplied HTML. Reuse the existing accessible modal primitive, shared 40% on-surface scrim, white/lowest surface, outline, 12px radius, 16px panel padding, shared modal shadow, 12px vertical gaps, 16px viewport inset, and bounded internal vertical scrolling.

- **Change rejection checkpoint?** Compact panel, maximum 512px. Name old/new full labels, state that other outcomes/dates/feedback/reflection do not change automatically, provide Cancel and **Save rejection stage**. Conflicting explicit facts route to Edit rejection details rather than silent replacement. Pending/uncertain changes keep the old timeline visibly canonical.
- **Edit rejection details** Panel maximum 640px, an explicit new design value. Field order: optional Rejected on date; Rejected at stage select; optional Reason label input; optional Recruiter / interviewer note textarea (4 rows); optional Checkpoint facts group with the four ordered checkpoint labels, recorded outcome select and optional outcome date. Stack fields by default; date/stage may share two equal columns at/above 640px if the panel has space. Feedback label/provenance remains explicit. The target rejection checkpoint shows Rejected here; it cannot also silently retain Passed/Skipped/Not reached. Footer Cancel then primary **Save rejection details**. Reflection is not a field in this dialog and is not saved by it.
- **Reopen to Backlog?** Compact panel, maximum 512px. Name position/company, Rejected → Backlog, retention of prior records and feedback/reflection, no submission or scheduling. Cancel then **Reopen to Backlog** using established confirmation treatment. Pending disables duplicates. A confirmed no-write failure adds no status/episode mutation and retains unresolved state; an uncertain outcome requires canonical-state reconciliation before retry/navigation. Neither cancellation nor failure restores drafts the user explicitly discarded before opening this confirmation.
- **Discard unsaved changes?**, **Clear saved reflection?**, and conflict/reload reconciliation use existing dialog patterns. Identify the actual scope. Saving one dirty scope cannot dismiss another as if all edits were saved. Read committed content before asking to discard a draft; never silently replace it.

All forms have associated labels/errors, real native controls, visible focus, initial focus, trapped Tab/Shift+Tab, Escape through guards, background inertness, and focus restoration. After successful reopen route focus to the visible Pipeline card title or heading. After a metadata save return focus to its trigger unless the user moved elsewhere. Never trap focus in a disabled or removed selector. Dialog content/confirmation copy uses escaped text, not user-supplied HTML.

## Reference fixtures versus production states

The prototype has three examples, not personal onboarding data: a Vietnamese Business Analyst rejected at Resume with 64% fit, a Backend Node.js role rejected at Behavioral with 81%, and a QA role rejected at Technical with 79%. Each includes a company, filename, December 2026 dates, compensation, feedback, lesson, job summary, and three requirements. Do not seed or display them as saved applications. No HR-rejection fixture is supplied; implementation acceptance must cover it separately with fictional data.

The first static reason label differs from the runtime value, the first rejected-at label shortens on render, and the third selector title omits Engineer. Target labels come consistently from canonical saved data/full checkpoint labels, not whichever string happened to be rendered first. The source's success banner after reopen is not proof of a status change. A true pending/error/empty state is preferable to visually matching fabricated successful data.

## Design acceptance checklist

- Compare source-derived hierarchy, centered 1440px content cap, 16px section spacing, progress card, 5:7 feedback/reflection and 7:5 job grid, borders/radii, exact text hierarchy, and button emphasis. Record intentional responsive/provenance adaptations rather than claiming pixel parity.
- Check viewport widths 1600, 1440, 1024, 1023, 768, 680, 679, 640, 639, 480, 479, and 360px, plus 200% zoom. Verify timeline 4/2/1 transitions, no crowded status labels, all header/dialog fields reachable, wrap behavior, no page-level horizontal scrolling, and no forced 1024px minimum height.
- Check all rejection checkpoints including HR, unknown legacy checkpoint, known/unknown outcomes, skipped/non-linear evidence, missing dates, missing feedback/reason/submission/assessment/snapshot, current saved data fallback, long filenames, and long Vietnamese prose.
- Verify loading, empty, not-found, read error, dirty reflection, pending/failed/conflicting metadata save, pending/failed/uncertain reflection save, checkpoint confirmation, concurrent change, reopen cancel/pending/failure/success, and Pipeline-filter hiding states. Do not review only the three complete fixtures.
- Test keyboard-only navigation, native selects, complete modal focus/guards, status and error announcements, non-color status meaning, high contrast, reduced motion, long content at zoom, and normal document scrolling. Selected checkpoint tiles are read-only evidence, not implied buttons.
- Verify packaging uses only local assets, no reference inline scripts, no dynamic innerHTML for personal content, no automatic scoring/provider traffic, no fabricated job facts or timestamps, no raw paths, and no destructive reset on reopen.
- Record actual local/manual evidence during implementation. This documentation task executes no application code, tests, builds, browser rendering, or migrations.
