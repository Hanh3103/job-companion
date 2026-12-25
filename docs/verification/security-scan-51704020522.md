# Security scan 51704020522 follow-up

## Findings addressed in source

- Added a seven-day Dependabot cooldown for both npm and GitHub Actions version updates, matching the two reported configuration findings.
- Added min-release-age=7 to .npmrc, retaining lifecycle-script blocking, exact saves, auditing, lockfiles, and strict TLS. npm 11.10.0 or newer is required. The existing build-and-test workflow now checks that version before dependency installation and fails closed on older npm; it does not upgrade or install npm automatically. Local developers must also use a supported npm version. Release-age windows can delay newly published security fixes as well as ordinary updates.
- Reviewed the WebSocket finding in configureSession.ts. The matched URL patterns select requests for unconditional cancellation, not connection creation. Retained all four blocked schemes and permission denials, adding only a rule-specific, line-local false-positive annotation. Added a Session stub regression test proving the filter and cancellation callbacks are retained. No scan rule or global exclusion was added or removed.

## Findings still open

Three missing-integrity findings remain in design/approved/spec-001/applications.html, applications-form.html, and required-states.html. They load the Tailwind Play CDN. No matching local compiled stylesheet is checked in. Replacing the script without that stylesheet would change the approved references' appearance. No integrity hash was invented, no finding was suppressed for these files, and they were not excluded from scanning. A faithful local stylesheet must be produced and visually verified before replacing those CDN scripts. The mockups also retain their original external font references; this change does not claim they are offline-safe.

## Evidence and limits

Read the existing GitHub Actions job log and compared the affected files with current main. The reported run scanned merge commit 010f9ef49c6036c3a4ab9af7c6a7554769950821064fe0f544d559fa7f18630a, before the later startup/migration repair. Seven blocking findings consisted of two Dependabot entries, one npm setting, three mockup scripts, and one network-denial false positive.

Source-only review. No tests, builds, application code, package installs, database operations, coding environments, coding sessions, or manual workflow dispatches were run. No claim that a new Semgrep scan passed. Existing automatic push workflows are unchanged.

## Primary references

- [Dependabot cooldown configuration](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#cooldown)
- [npm 11.10.0 release](https://github.com/npm/cli/releases/tag/v11.10.0)
- [Tailwind v3 Play CDN](https://v3.tailwindcss.com/docs/installation/play-cdn)
