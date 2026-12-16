# Design implementation notes

The renderer now uses shared CSS tokens from `src/renderer/tokens.css`, mapped from `design/DESIGN.md`. `styles.css` applies the warm palette, semantic status colors, spacing, shapes, focus treatment, and a 42/58 list/detail layout at 1024px and above. Below that width the panes stack without resetting form state. Date labels show YYYY-MM-DD; native date inputs can still display according to the Windows locale while retaining calendar values.

Plus Jakarta Sans, Be Vietnam Pro, and Fragment Mono are declared in local font stacks, but their font files have not been supplied or added. Windows system fonts are fallbacks. No CDN request or new dependency was introduced. Bundle licensed local font assets separately for identical typography across machines.

Application row height may grow beyond compact guidance to preserve multiline Vietnamese text without clipping. Status names remain visible; color is not the sole status signal. The vivid orange swatch is available as a token but is not forced into text/background pairs that have not been checked for contrast.

The supplied Stitch HTML files remain linked references, not local exports. Missing component sticker sheets were not invented. Rendering has not been compared against screenshots, and contrast, font rendering, keyboard behavior, build, and tests have not been executed. This change is not a claim of accessibility compliance.

CRUD, validation, IPC, persistence, and confirmation logic are unchanged. The only component logic change is formatting date labels as stored calendar strings.
