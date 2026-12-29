---
name: "Offline Job Tracker — Design System"
description: "Modern, warm Windows desktop design system built around the ColorHunt Crimson Brick, Vivid Tangerine, Warm Cream, and Forest Olive palette with full Vietnamese diacritic typography."
---

## Overview

A focused, modern, and reliable Windows desktop workspace built for job seekers managing applications offline. Rather than an analytics dashboard or noisy SaaS portal, the interface prioritizes fast scanning, clear form hierarchy, unambiguous required-field markers, and full legibility for both English and Vietnamese text with diacritics.

The aesthetic pairs **Warm Parchment** tonal surfaces with **Crimson Brick** (`#8B2626`) primary actions, **Forest Olive** (`#486C2F`) secondary accents, **Vivid Tangerine** (`#EF6905`) highlights, and **Warm Cream** (`#F1E5A1`) status containers, using soft rounded corners and subtle tonal separation so long editing sessions feel effortless.

## Colors

The palette retains the four ColorHunt swatches: Crimson Brick (`#8B2626`), Vivid Tangerine (`#EF6905`), Warm Cream (`#F1E5A1`), and Forest Olive (`#486C2F`). Pipeline stage pills use the current labels: Backlog, Resume, Interview, Offer, Rejected, and Discard. Use the paired text and container tokens; a palette entry alone is not evidence of contrast or accessibility compliance.

- **Primary:** Crimson Brick deepens to `#65080F` on hover for actions such as **Add application** and **Save application**.
- **Stages:** Backlog is neutral, Resume uses info tokens, Interview uses warning tokens, Offer uses success tokens, Rejected uses error tokens, and Discard uses an outline. Forest Olive also supports focus and secondary accents; Vivid Tangerine remains available as a highlight, not a required text color.
- **Surfaces:** Warm Parchment (`#FAF9F5`) forms the canvas. White supports cards and fields; `#EFECE2` and `#E8E4D8` support tonal separation and hover states.
- **Status and feedback:** Keep labels visible. Do not communicate state by color alone.

```yaml
colors:
  crimson-brick: "#8B2626"
  vivid-tangerine: "#EF6905"
  warm-cream: "#F1E5A1"
  forest-olive: "#486C2F"
  primary: "#8B2626"
  on-primary: "#FFFFFF"
  primary-container: "#65080F"
  on-primary-container: "#FFEDEB"
  secondary: "#486C2F"
  on-secondary: "#FFFFFF"
  secondary-container: "#D2FEB0"
  on-secondary-container: "#173801"
  tertiary: "#9E4300"
  on-tertiary: "#FFFFFF"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#690005"
  success: "#486C2F"
  on-success: "#FFFFFF"
  success-container: "#D2FEB0"
  on-success-container: "#173801"
  warning: "#9E4300"
  on-warning: "#FFFFFF"
  warning-container: "#F1E5A1"
  on-warning-container: "#3B2600"
  info: "#793100"
  on-info: "#FFFFFF"
  info-container: "#FFDBCB"
  on-info-container: "#552000"
  surface: "#FAF9F5"
  surface-dim: "#E6E1D6"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#F5F2EB"
  surface-container: "#EFECE2"
  surface-container-high: "#E8E4D8"
  surface-container-highest: "#E0DCD0"
  on-surface: "#1C1B18"
  on-surface-variant: "#4B463F"
  outline: "#747779"
  outline-variant: "#CEC8BA"
```

## Typography

**Plus Jakarta Sans**, **Be Vietnam Pro**, and **Fragment Mono** are preferred faces in the local heading, body, and monospace stacks. They take effect when installed locally; no font files are bundled and no CDN is used. The fallback stacks use Segoe UI and system fonts for headings/body and Consolas/Courier New for monospace. Verify long Vietnamese text with the actual fonts available on Windows.

```yaml
typography:
  headline-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.3px
  headline-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Be Vietnam Pro"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Be Vietnam Pro"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Be Vietnam Pro"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 15px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Fragment Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The current shell uses a 200 px desktop sidebar and a flexible work area; a narrow window moves navigation above the content. Pipeline offers Board and List. The unfiltered board has six equal columns on wide content, then three, two, or one as its container narrows. It does not require horizontal stage scrolling. Application details and add/edit forms are separate views rather than a fixed 42/58 master-detail grid. Resume and Interview workspaces use their own responsive layouts while reusing the same spacing tokens and controls.

Use compact spacing without clipping Vietnamese or forcing fixed-height cards on multiline content. Keep focus and actionable controls visible at narrow widths and increased zoom.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 20px
```

## Elevation & Depth

Visual hierarchy relies on **Tonal Layers** paired with subtle `1px` `outline-variant` hairlines rather than heavy drop shadows. Elevated confirmation dialogs (`Unsaved changes`, `Delete application`) use a crisp modal surface (`surface-container-lowest`) over a `scrim` backdrop with a soft ambient shadow.

## Shapes

**Soft Rounded** geometry (`8px` default for inputs and buttons, `12px` for cards and modal containers, `9999px` for status badges and filter chips) balances Windows desktop precision with approachable warmth.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp and immediate so keyboard navigation and state transitions feel responsive without distracting from reading or data entry.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 140ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, calm, and factual. Never celebratory or salesy.
- **Capitalisation:** Sentence case for all headings, form labels, buttons, and status badges (`Add application`, `Save changes`, `Unsaved changes`).
- **Terminology:** Use *Application*, *Position*, *Company*, *Status*, and *Deadline* for their respective record concepts. Use *Resume* and *Interview* for current workspaces; do not invent alternate stage labels.
- **Action labels:** Use specific verb-object phrases (`Add application`, `Save application`, `Discard changes`, `Delete application`, `Retry delete`, `Clear filters`).
- **Disclosures and errors:** Use clear local-storage copy without implying encryption. State what failed, whether input or the saved record was retained, and a next action. Disclose external OS viewing where a user can open an original PDF.
- **Dates:** Display calendar dates in unambiguous `YYYY-MM-DD` format with `tabular-nums` so deadline sorting is immediately scannable.

## Components

Use the production React controls under [`src/renderer/components/ui/`](../src/renderer/components/ui/), including `TextField`, `SelectField`, `DateTimeField`, `Modal`, and `Icon`. Shared button, form, and dialog styles live in [`src/renderer/styles.css`](../src/renderer/styles.css); design tokens live in [`src/renderer/tokens.css`](../src/renderer/tokens.css). Feature-specific cards and layouts stay in their feature stylesheets and reuse those tokens.

The repository does not contain canonical HTML sticker sheets or a `design/components/` folder. Approved design exports, where referenced in planning records or Git history, are reference material rather than runtime assets. See [implementation notes](IMPLEMENTATION.md) for current source and verification limits.
