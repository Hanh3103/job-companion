# Design implementation notes

## Current source

The React renderer is the production UI. [`src/renderer/tokens.css`](../src/renderer/tokens.css) maps the [shared design system](DESIGN.md) to local CSS variables; [`src/renderer/styles.css`](../src/renderer/styles.css) supplies base typography, controls, and focus styles. Shared components include local SVG icons; there is no production dependency on a design export, remote font, or icon CDN. The named design fonts are preferred only when available locally. Windows and system stacks supply fallbacks.

- **Shell and Pipeline:** [`applications.css`](../src/renderer/features/applications/views/applications.css) provides the sidebar and flexible content shell, a six-stage Board that wraps to three, two, or one columns with available space, and a List alternative. The current detail and create/edit screens are separate views. The original 42/58 layout described an early implementation, not the current shell.
- **Resume:** [`resumeLibrary.css`](../src/renderer/features/cv/views/resumeLibrary.css) and [`resumeStage.css`](../src/renderer/features/cv/views/resumeStage.css) style the library, master editor, and application Resume workspace. The master editor orders LaTeX source, PDF extraction, and PDF file controls, keeping extraction separate from the original attachment.
- **Interview:** [`interviewStage.css`](../src/renderer/features/interview/views/interviewStage.css) lays out three round cards across wide screens, two up to 900 px, and one at 680 px or below. The Mock interview and Prepare notes tabs use the shared theme.

Calendar dates are stored as `YYYY-MM-DD`; a native date input may format them in the Windows locale. Let rows and cards grow for multiline and Vietnamese text instead of assuming a fixed height. Keep status text visible, not color alone.

## Reference and verification limits

The [early Pipeline and Dashboard design contract](SPEC-002-003.md) records decisions from two reference images. Earlier Stitch HTML was reference material; unused exports were removed and remain in Git history. There are no checked-in component sticker sheets. Do not treat mockup metrics, screenshots, or this source description as production behavior or evidence of visual parity.

Local visual review should cover keyboard focus, dialogs, long text, date controls, zoom, narrow and wide widths, and contrast with local fonts. This document makes no new claim of visual verification, accessibility compliance, build success, or runtime behavior.
