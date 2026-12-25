# Duplicate master review and checkbox correction

## Evidence and limits

Read-only source review of commit `c177c55e9b92cb2e419564c0d0e7b1e046ec1aa4cab57b39bdc841bb70f78b07`, followed by a scoped selection-control stylesheet correction. No dependencies, project code, tests, type checks, builds, Electron app, environments, CI dispatch, or actual databases were run or opened. The screenshots demonstrate the reported layout, not verification of the correction.

## Detection review

- `resumeDuplicatesRepository.ts` scans active and archived master entries. PDF evidence compares hashes computed from nonempty stored PDF bytes, independently of titles, filenames, and reported sizes. Reviewed-text evidence normalizes NFKC, line endings, trimming, and whitespace; fewer than 40 Unicode code points is ignored. This is not semantic resume similarity, OCR, or comparison of extracted text from differently encoded PDFs.
- A PDF match or eligible normalized-text match connects entries. The scan merges connected components, so not every pair in one mixed-evidence group necessarily shares identical PDF bytes or reviewed text.
- Scanning is read-only. Cleanup rescans inside a savepoint, requires the complete selected group and current revisions, validates that the retained ID belongs to the group, rejects overlapping selections, and rechecks application links before deletion. Retained masters are skipped; only unused non-retained masters are deleted, with rollback on failure.
- IPC uses strict schemas and trusted main-frame/window checks. Scan responses omit raw source text, PDF bytes, and content hashes.

## Unresolved review finding

Mixed-evidence or reviewed-text-only groups can contain different PDFs. Retaining a text-only master, or one with different PDF bytes, can discard PDF content not present in the retained master. The final screen gives a general stored-PDF deletion notice, but the content-loss warning helper only compares reviewed text, notes, and LaTeX; it does not provide an owner-specific PDF-loss warning. Group evidence badges also do not identify individual matching pairs. This is reported rather than changing grouping or deletion policy in a checkbox-layout fix.

## Checkbox correction

The shared stylesheet gives every label `flex-direction: column`, and every input text-field width/padding. The duplicate label overrides display and alignment but previously omitted direction, putting the checkbox above its text. Retained-master radio labels had the same missing direction override.

The scoped correction explicitly uses horizontal labels with top alignment for wrapped text, a 24px minimum group-label target, and native 18px nonshrinking checkbox/radio controls with zero text-field padding and reset margins. It keeps the enclosing clickable label, native keyboard behavior, theme accent, and disabled state. No event handler, matching rule, confirmation step, database schema, or deletion policy changed.

Regression source checks the scoped rules and server-rendered unchecked, selected, and busy group markup. These are authored tests only, not computed-layout or interaction evidence.

## Local verification pending

1. Open Detect duplicates with fictional fixtures. Check checkbox placement, clicking the label text, Space to toggle, visible focus, and independent selection of multiple groups.
2. Confirm selected groups enables only after a selection, and unselecting clears the retained choice as before. Check Back and Cancel and that busy controls remain disabled.
3. In the retained-master step, verify radios stay beside their details, arrow-key selection works natively, and linked-master blocks remain unchanged.
4. Check narrow widths, increased zoom, wrapped Vietnamese labels, evidence badges, and high-contrast mode. Run the existing type check, tests, and build locally if desired. No passing result is claimed here.
