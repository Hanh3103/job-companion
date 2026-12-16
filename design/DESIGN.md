---
name: "Offline Job Tracker — Design System"
description: "Modern, warm Windows desktop design system built around the ColorHunt Crimson Brick, Vivid Tangerine, Warm Cream, and Forest Olive palette with full Vietnamese diacritic typography."
---

## Overview

A focused, modern, and reliable Windows desktop workspace built for job seekers managing applications offline. Rather than an analytics dashboard or noisy SaaS portal, the interface prioritizes fast scanning, clear form hierarchy, unambiguous required-field markers, and full legibility for both English and Vietnamese text with diacritics.

The aesthetic pairs **Warm Parchment** tonal surfaces with **Crimson Brick** (`#8B2626`) primary actions, **Forest Olive** (`#486C2F`) secondary accents, **Vivid Tangerine** (`#EF6905`) highlights, and **Warm Cream** (`#F1E5A1`) status containers, using soft rounded corners and subtle tonal separation so long editing sessions feel effortless.

## Colors

The palette preserves all four ColorHunt swatches verbatim—Crimson Brick (`#8B2626`), Vivid Tangerine (`#EF6905`), Warm Cream (`#F1E5A1`), and Forest Olive (`#486C2F`)—and maps them to contrast-compliant desktop surfaces and semantic status containers for application stages (`Saved`, `Applied`, `Interviewing`, `Offer`, `Rejected`, `Withdrawn`) and validation/error states.

- **Primary & Containers:** Crimson Brick (`#8B2626`, deepening to `#65080F` on hover) anchors primary actions such as **Add application** and **Save application**.
- **Secondary & Highlights:** Forest Olive (`#486C2F`) supports secondary accents and `Offer` / `Success` states, while Vivid Tangerine (`#EF6905`, paired with high-contrast `#9E4300` text/icons) and Warm Cream (`#F1E5A1`) power `Interviewing` / `Warning` badges and warm highlights.
- **Surfaces:** Warm Parchment (`#FAF9F5`) forms the window canvas, stepping up to pure white (`#FFFFFF`) for the list and form cards and `#EFECE2` / `#E8E4D8` for subtle toolbars and hover states.
- **Status & Semantic Roles:** Semantic hues (`success`, `warning`, `info`, `error`) are paired with high-contrast `on-*-container` text and always accompanied by a text label—never color alone.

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

**Plus Jakarta Sans** provides crisp geometric headings, **Be Vietnam Pro** handles all UI labels, table cells, and multiline Vietnamese/English inputs with generous x-height and clean diacritic stacking, and **Fragment Mono** renders inert HTTPS URLs and date/code tokens.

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

A **Fluid Master-Detail Desktop Grid** adapts smoothly to Windows window resizing. At `1024px+`, the Applications list (42% width) sits beside the Create/Edit inspector (58% width). Below `1024px`, the layout stacks or switches between list and form while preserving all inputs. A 4px base step governs all spacing, with compact utility density (`36px`–`44px` table rows, `12px`–`16px` form gaps).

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
- **Terminology:** Consistently use *Application*, *Position*, *Company*, *Status*, and *Deadline*. Never substitute *Opportunity*, *Lead*, or *Role*.
- **Action labels:** Use specific verb-object phrases (`Add application`, `Save application`, `Discard changes`, `Delete application`, `Retry delete`, `Clear filter`).
- **Disclosures & errors:** State local-only unencrypted storage discreetly in the header/footer. Error messages state what failed, confirm that user input or the record was retained, and offer a clear next action.
- **Dates:** Display calendar dates in unambiguous `YYYY-MM-DD` format with `tabular-nums` so deadline sorting is immediately scannable.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Select** → `@components/select.html` — `select-native`, `select-custom`
