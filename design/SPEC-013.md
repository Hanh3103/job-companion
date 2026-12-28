# SPEC-013 design reference contract

Status: Proposed design; not implemented or pixel-verified.

## Reference and interpretation

This contract accompanies [SPEC-013](../docs/specs/013-work-situations.md). Source is the supplied [685-line Work Situations HTML](https://uploads.linear.app/84070db9-ffe2-4859-abc6-fb5c7801bda6/e902e1a5-240e-4b07-b304-af62fec65d29/bafb990d-e15e-4d59-9acf-07b892ceec15). Measurements below come from its token configuration and utility classes, not a rendered screenshot or a claim of tested browser geometry.

The source uses CareereLift branding, external Tailwind/fonts/icons, hardcoded data, and demo JavaScript. Reproduce its information hierarchy and component treatment within Job Companion, not its executable markup, network dependencies, fake AI, or data-loss behavior. Feature behavior, persistence, consent, and guard rules are authoritative in SPEC-013.

## Shell and responsive geometry

| Area | Reference measurement | Job Companion requirement |
| --- | --- | --- |
| Sidebar | 192px fixed width, 12px padding, 16px group gap, 32×32px brand tile | Reuse the existing sidebar shell and its responsive behavior. Do not globally resize it or replace current destinations to match a single mockup. Add the active Work Situations entry with the existing local icon system. |
| Body | Flex shell, `min-height: 1024px`; the screen-height class occurs only in metadata | Use the existing viewport-filling app shell with normal document scrolling. Do not force a 1024px minimum height on short windows. |
| Header | White/lowest surface, bottom 1px outline-variant border, 20px horizontal and 12px vertical padding | Preserve these content insets using shared tokens. Title block and action group wrap with 12px gap. |
| Banner | Full content width directly after header; 20px horizontal and 8px vertical padding | Remains in document flow, not a toast covering content. Dismiss button aligns right. |
| Main | 20px horizontal and 16px vertical padding; 16px grid gap; items aligned to top | Use `min-width: 0` for grid children. No page-level horizontal scrolling. |
| Desktop workspace | 12-track grid, list spans 5 and right workspace spans 7 | Equivalent `minmax(0, 5fr) minmax(0, 7fr)` split, after the 16px gap. No fixed card heights. |
| Workspace breakpoint | HTML uses Tailwind default `lg`, interpreted as 1024px viewport width | At 1024px and above use the 5:7 split; below 1024px stack list, solution, AI in that DOM/reading order. This reference-specific threshold is intentional; do not claim the HTML uses the 900px threshold in other specs. |
| AI input pair | Single column below default `sm` (640px), two equal columns at/above 640px | Match 640px threshold, allow labels/controls to wrap. |
| List search/type pair | Always two equal columns in the reference | Two columns when space permits; stack below 480px as an intentional narrow-window adaptation. |
| Add dialog | Fixed centered overlay, 16px outer inset; panel full width up to default `max-w-lg` (512px) | Maximum width 512px including padding/border, viewport-bounded height, internal vertical scrolling on short windows. |

At 360px viewport width, avoid a permanently visible 192px sidebar consuming the work area. Reuse the app's compact/stacked navigation behavior; if a new narrow adaptation is needed, keep navigation reachable without horizontal scrolling or a newly hidden feature. Use 12px main/header side insets below 480px, an explicit departure from the reference's fixed 20px. Long titles, badges, feedback, dialog actions, and button groups wrap. Preserve text and accessible names rather than ellipsizing essential information.

Do not introduce sticky panels, a fixed list height, nested list scrolling, draggable dividers, animations, or a modal background click behavior merely by assumption. The reference does not define them. Default to page scrolling; dialog scrolling is the explicit exception above.

## Shared visual tokens

Use `src/renderer/tokens.css` and [DESIGN.md](DESIGN.md), not a second theme. The reference palette matches these semantic values.

| Role | Token/value | Use here |
| --- | --- | --- |
| Page | surface `#FAF9F5` | Main background |
| Cards/header | surface-container-lowest `#FFFFFF` | Cards, header, dialog, neutral buttons |
| Subtle surface | surface-container-low `#F5F2EB` | List toolbar, selected/hover row, textareas |
| Recessed grouping | surface-container `#EFECE2` | Source-tab track, Built-in badge |
| Main text | on-surface `#1C1B18` | Titles, input text |
| Supporting text | on-surface-variant `#4B463F` | Context, metadata, helper text |
| Borders | outline-variant `#CEC8BA` | 1px cards, dividers, fields |
| Primary | primary `#8B2626`, on-primary white; hover primary-container `#65080F` | Add situation, active navigation, Apply action; 4px selected-row stripe |
| Secondary | secondary `#486C2F`, on-secondary white | Generate action, focus treatment |
| Positive | success `#486C2F`; success-container `#D2FEB0`, on-success-container `#173801` | Saved readiness, success banner; summary/Self-added pill uses matching secondary-container treatment |
| Information | info-container `#FFDBCB`, on-info-container `#552000` | Communication badge |
| Warning | warning `#9E4300`; warning-container `#F1E5A1`, on-warning-container `#3B2600` | Needs solution text, Workplace badge, Scenario advisor pill |
| Error | error `#BA1A1A`; error-container `#FFDAD6`, on-error-container `#690005` | Delete text, failed-operation banner/field errors |
| Overlay | scrim `rgb(28 27 24 / 40%)` | Modal backdrop only |

Spacing scale is 4, 8, 12, 16, 24px, with 32px section and 20px page-margin tokens. Radii are 6px small, 8px default controls, 12px cards/dialog, 16px large, and 9999px pills. Use the semantic tokens, not repeated hex literals in feature CSS.

Ordinary state transitions are 120ms ease-out. The source defines 200ms enter and 140ms exit tokens but does not implement modal motion. Do not infer an animation requirement. Respect reduced motion. Never use colors alone for source/type/readiness/error meaning.

## Typography and assets

The first source font configuration names Plus Jakarta Sans / Be Vietnam Pro / Fragment Mono; a later script overrides it to Mulish / Radio Canada Big / Source Code Pro. Record that distinction, but retain Job Companion's existing locally available fonts/fallbacks. Do not download either font set or change global typography solely for this feature. Match size, weight, line height, and hierarchy through the shared tokens.

| Text role | Size / line height / weight | Tracking | Placement |
| --- | --- | --- | --- |
| headline-md | 18 / 26px / 600 | −0.2px | Work Situations h1 |
| title-md | 15 / 22px / 600 | 0 | Selected title, AI card heading, modal title |
| label-lg | 14 / 20px / 600 | 0 | Add situation; row title uses heading family. Generate, Apply, and Save situation instead use label-md. |
| body-sm | 13 / 19px / 400 | 0 | Subtitle, context, inputs, helpers, banners |
| label-md | 12 / 16px / 600 | +0.1px | Summary counts, source tabs, field labels, small actions |
| label-sm | 11 / 15px / 500 | +0.2px | Source/type/readiness/date metadata |
| mono-sm | 12 / 18px / 400 | 0 | Only technical request detail when needed, not ordinary scenario prose |

The source also defines headline-lg 24/32/700 and body-md 14/21/400, but does not require using them for this screen. Only the saved-solution and AI-output textareas use body-sm with the source's relaxed line height, approximately 1.625 (21.125px at 13px), rather than a monospace editor. The modal's 2- and 3-row textareas retain body-sm line height of 19px. Control heights remain content-driven; row counts are initial textarea heights, not fixed heights.

Use local icons with equivalent meanings: forum/conversation for navigation, add, close, delete, save, AI/sparkles, copy, check, error. Exact source sizes are 16px for delete/save/copy/apply and the banner dismiss icon; 18px for navigation/add/generate, the banner status icon, and the modal close icon; 20px for the AI header and brand tile. Decorative icons are hidden from assistive technology. Icon-only buttons need explicit accessible names. No Material Symbols font dependency.

## Header and feedback

Order is title and count pill, subtitle below, Add situation action aligned opposite on wide screens. Subtitle is **Prepare communication and workplace scenarios with saved solutions and AI-assisted response drafting.** It is intent, not proof that AI is configured; unavailable AI remains visibly explained in its card.

The summary pill has 8px horizontal/2px vertical padding, full radius, secondary-container colors, label-md text, and tabular numerals. Counts use actual loaded data. Primary Add action uses 16px horizontal/8px vertical padding, 8px radius, 8px icon/text gap, primary fill and white label.

The dismissible banner sits below the header. Success uses success-container/on-success-container; errors use error-container/on-error-container, not a green message with an error icon. Banner icon/text have 8px gap; banner content/dismiss groups have 12px gap. Success/status uses a polite live region; actionable failures use an error announcement. Render dynamic text as text, not HTML.

Messages reflect confirmed effects: **Situation added locally**, **Solution saved locally**, **Solution staged in editor — save to keep it**, **Draft copied**, or a safe failure. Do not show Saved after only applying, Copied after a clipboard error, or Generated before a valid result. Dismissal does not clear editor errors or operation state.

## Left list panel

The panel has lowest-surface fill, 1px outline-variant border, 12px radius, no imposed height. Toolbar has low-surface fill, 12px padding, bottom border, and 8px vertical gap.

Source tabs sit in a recessed rounded track with 4px track padding and 4px gaps. Exact labels are **All (N)**, **Built-in (N)**, **Self-added (N)**. Each tab flexes equally, has 8px horizontal/4px vertical padding, 8px radius, and label-md type. Selected tab is white with on-surface text and subtle elevation; unselected tabs are muted and gain clear hover/focus treatment. Do not rely on an undefined `shadow-xs` utility for essential selection visibility.

Use semantic source filters with one selected value. If retaining tab semantics, implement a complete tablist/tab/tabpanel relationship with roving focus, Arrow Left/Right, Home/End, and activation of the corresponding filtered list. Do not copy only `role=tab` and click handlers. Search has visible or programmatic label **Search situations**, placeholder **Search situations...**. Type select is **Filter by situation type**, with **All types**, **Communication**, **Workplace**. Both use 8px horizontal/4px vertical padding, 8px radius, white fill, body-sm text, and 1px outline-variant border. Add matching-result text as a compact live helper, not an extra toolbar action.

Rows are full-width text-aligned buttons separated by 1px outline-variant dividers. Padding is 12px and internal vertical gap 4px. First line contains source/type pills on the left and readiness on the right, wrapping rather than colliding. Row pills use 4px horizontal/2px vertical padding; pair gap is 6px. The title is below, heading family with label-lg metrics, naturally wrapping. Do not add context previews, dates, avatars, menus, or score widgets absent from this reference.

Selected row uses low-surface fill and a 4px primary left stripe; reserve equivalent inline space on unselected rows so text does not jump. Unselected hover also uses low-surface fill, so selected semantics and stripe remain necessary. A 2px secondary focus indicator must remain visible and not be clipped by card overflow. Expose selection programmatically, for example a labeled list with current/pressed item buttons; do not fake a listbox without its full keyboard model.

Built-in pill is neutral; Self-added is secondary-container green. Communication is info-container peach; Workplace is warning-container cream. **Solution ready** uses success text; **Needs solution** uses warning text, based on saved effective content only.

Zero matches shows **No situations match your current filter.** with 16px padding and centered body-sm supporting text. Load failure instead shows retry/error and does not present zero counts. The right workspace has a genuine no-selection state when no record matches.

## Right solution card

Lowest-surface card, 12px radius, 1px outline-variant border, 16px padding, 12px vertical gaps. Header is a wrapping horizontal group with 12px gap, 8px bottom padding, and divider.

Left header group contains source/type pills (8px horizontal/2px vertical), selected h2, and context, with 4px gaps. All long text wraps. Empty context shows **No context added** as helper only. The right **Delete** button is hidden for built-ins and visible for self-added records, with 8px horizontal/4px vertical padding, 4px icon gap, error text, neutral fill/border, and error-container hover.

The editor label is exactly **Saved Solution / Playbook**, with actual update metadata aligned opposite and wrapping beneath when needed. Show explicit built-in-example, empty, unsaved, stale, saving, and failed-save states without replacing editor text. The textarea starts at 5 rows, resizes vertically, uses 8px padding, low-surface fill, body-sm relaxed text, and a 1px outline-variant border.

Placeholder is **Write your practical solution, boundary, or talking points for this situation...** Footer helper is **Keep your go-to response ready for interviews and daily work.** **Save solution** is trailing, neutral white with primary text/border, 12px horizontal/4px vertical padding, 6px icon gap, label-md text. Footer wraps with 8px gap. Save state must not be confused with Generate or Apply.

## AI support card

Same card shell and spacing as the solution card. Header has local AI icon at 20px in secondary, **AI Solution Support** h3, and trailing cream **Scenario advisor** pill. Header bottom padding 8px plus divider; wrapping gap 8px.

The input grid has a 12px gap. First field label is **Response approach**, with options in this exact order: **Diplomatic & collaborative**, **Direct & boundary-setting**, **Executive & solution-first**, **De-escalation & empathy**. Second label is **Stakeholder / goal note**, initially empty, placeholder **e.g. Manager, 1-on-1, protect scope**. Label/control gap is 4px. Controls match list-field treatment. Do not prefill **Tech Lead & PM · protect sprint quality**.

Next row contains **Generates a structured script and next steps tailored to your stakeholder context.** and trailing **Generate AI solution**. Generate is the secondary-filled action, white label, 12px horizontal/4px vertical padding, 6px icon gap. No request starts until the separate exact-payload consent dialog is accepted. When unavailable, show the reason and a Settings route without hiding or disabling the manual solution card. During generation show status and Cancel request; do not leave a clickable duplicate-send action.

Output label is **AI-Suggested Response & Action Plan**. Textarea starts at 6 rows with the same plain-text styling/resizing as the solution editor; output starts empty and is editable. It does not populate from selection, the saved solution, or a template. Mark AI draft/manual edits/stale output visibly in nearby helper text. Safe output contains **Suggested Script:** and **Next Step:** sections, without rendering provider HTML or executable links.

Footer actions are end-aligned, wrapping with 8px gap, in this order: **Copy AI draft** (neutral outlined) then **Apply to saved solution** (primary-filled). Both use 12px horizontal/4px vertical padding and 6px icon gap; label-md text. Disable for empty output or conflicting busy operations. Adjacent apply help is mandatory: **Replaces the editor only. Save solution to store it locally.** Different nonblank editor text requires replacement preview/confirmation; identical text does not. Applying never immediately persists or regenerates output.

The exact-payload consent dialog, cancellation, unavailable/error/stale states, and overwrite guard are required product adaptations missing from the HTML. Use the existing app dialog primitive, same 512px maximum and semantic treatment, with no raw credential in its preview. Long previews scroll within the modal rather than growing outside the viewport. Dirty guards must recheck remaining AI/note/approach state after saving the solution; no Save action silently discards the other editors or completes pending navigation.

## Add Work Situation dialog

Overlay covers the viewport with the shared 40% scrim. Panel has white/lowest surface, 1px outline-variant border, 12px radius, shared modal shadow, 16px padding, and 12px vertical gap. Reference `shadow-lg` is not a reason to introduce a new global shadow system.

Header is **Add Work Situation** with a close icon named **Close modal**, divider, and 8px bottom padding. Form field groups have 12px gaps and 4px label/control gaps.

| Order | Label | Control and placeholder |
| --- | --- | --- |
| 1 | Situation title | Required text input; `e.g. Stakeholder asks for an unreviewed hotfix before weekend` |
| 2 | Type | Select; Communication default, then Workplace |
| 3 | Context / what happened | Optional 2-row textarea; `Briefly describe who is involved and the tension...` |
| 4 | Solution (optional — or draft with AI after saving) | Optional 3-row textarea; `Your response or action plan...` |

Footer is end-aligned **Cancel** then primary **Save situation**, with 8px gap and 4px top padding. Cancel uses 12px horizontal/4px vertical padding; Save uses 16px horizontal/4px vertical padding. Inputs use white fill; textareas use low surface. Show bounds and associated validation errors without clearing fields. Busy submission has a real progress label and prevents duplicates.

Use a named modal dialog with background inertness, initial focus on title, trapped Tab/Shift+Tab, Escape routed through guards, and focus restoration to Add situation. Returning from a successful add may instead focus the new detail heading with an announced result. Dirty close does not reset the form until explicit discard. No unfocusable div-only modal copied from the HTML.

## State and interaction acceptance matrix

| State/action | Required presentation and behavior |
| --- | --- |
| Loading | Nonfabricated loading status; no stale working delete/save actions or fake counts |
| Read failure | Safe error/retry, drafts retained; not a zero-match panel |
| No matches | Exact list empty copy; no hidden editable selection in detail |
| Built-in selected | No Delete; example or saved-override provenance visible |
| Self-added selected | Delete available; real saved/empty solution state |
| Dirty solution | Unsaved label; readiness still reflects saved text; guarded navigation |
| Saved successfully | Update timestamp/readiness only after persistence; no AI regeneration |
| Save conflict/uncertain result | Preserve editor; explicit committed-version reconciliation before replacement/retry |
| AI unavailable | Reason and guarded Settings route; manual features remain usable |
| Consent open | Exact destination/model/content preview, costs/retention, Cancel/Send; no key values |
| Generating | One operation, status, Cancel request; conflicting actions guarded/disabled |
| AI failed/canceled | Safe specific status; preserve existing manual/AI editors, no simulated draft |
| AI stale | Historical-context label; fresh consent for regeneration or explicit manual review before apply |
| Apply | Confirm replacement if necessary, stage in solution editor, show unsaved help; no persistence |
| Clipboard failure | Error, text retained; never a copied-success banner |
| Delete | Actual scenario title and loss description, Cancel/destructive confirmation, atomic outcome |
| Empty/cleared solution | Needs solution after confirmed persistence; no hidden fallback to built-in example |

## Design acceptance checklist

- Compare the required hierarchy, 5:7 split, 16px gap, white card shells, selected-row stripe, source/type/readiness semantics, exact labels, and action emphasis with the supplied reference. This is source-level fidelity until reviewed locally, not a screenshot match claim.
- Check viewport widths 1440, 1024, 1023, 640, 639, 480, 479, and 360px. Confirm split/stack thresholds, narrow filter adaptation, sidebar usability, wrapping, normal page scrolling, and no horizontal overflow. At 200% zoom, layout may stack earlier as the viewport narrows; no controls disappear.
- Check long titles/context, 40,000-character manual solutions, Vietnamese accents, multiple lines, empty text, and unusual Unicode. No clipped focus outlines or title/readiness collisions.
- Test source-filter keyboard semantics, row selection, all form labels, announced counts/status/errors, disabled actions, contrast, visible focus, and complete modal focus/close restoration. Verify reduced motion and keyboard-only operation.
- Check clean/dirty/busy/no-selection/load-error/save-conflict/AI-unavailable/consent/generating/canceled/stale/copy-failed/delete-confirmation states, not just the happy-path fixture.
- Inspect packaged assets and renderer networking: no Tailwind script, remote font/icon fetch, inline demo script, fake provider success, fabricated personal entries, or branding substitution.
- Record actual local/manual evidence at implementation time. This documentation task executes no application code, tests, builds, or browser rendering.
