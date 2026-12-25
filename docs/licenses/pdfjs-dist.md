# PDF.js dependency review

## Scope

The user approved adding Mozilla PDF.js through `pdfjs-dist` for SPEC-006. The manifest pins **6.5.438**; no package was installed and no lockfile, registry integrity hash, dependency tree, audit result, or provenance verification was fabricated.

## Primary sources inspected

- Official release, published Nov 1, 2026: https://github.com/mozilla/pdf.js/releases/tag/v6.5.438
- API source at that release: https://github.com/mozilla/pdf.js/blob/v6.5.438/src/display/api.js
- Encryption metadata signal: https://github.com/mozilla/pdf.js/blob/v6.5.438/src/core/document.js
- License: https://github.com/mozilla/pdf.js/blob/v6.5.438/LICENSE

The upstream release and source were retrieved read-only. The release number is not a security clearance or proof of npm tarball integrity.

## License and distribution

Upstream uses Apache-2.0. An unmodified copy of its license is included alongside this note. Preserve the installed package's LICENSE, NOTICE, and other required third-party notices when building an installer. Transitive/optional dependencies and their licensing must be reviewed after resolving the actual lockfile; no packaged-distribution approval is claimed.

## Required local completion before use

Regenerate and review the lockfile under the repository's existing ignore-scripts policy, confirm the exact resolved package and dependency graph, check signatures/provenance where available, and run a fresh full dependency audit. Do not use a forced update or globally enable installation scripts. An existing lockfile does not include this newly declared dependency and `npm ci` cannot repair the mismatch.

Run type checking, tests, build, offline/network verification, adversarial-PDF/resource-limit checks, and Windows worker-resolution checks only when authorized. Packaging remains paused under the existing repository security policy.

## Application-specific limits

The renderer never receives raw extraction output. The main-side reader accepts only a native-picker-selected bounded PDF and the worker receives bytes, not a URL or renderer path. The parser is used for text only, with external resource fetching denied and no viewer or scripting manager. Parser stdout/stderr is drained without logging; only fixed error reasons and sanitized validated drafts leave the worker.

The worker has memory and execution limits but is not an OS security sandbox. A parser vulnerability can still affect the Node/Electron process; keep advisories under review and do not describe the application as security-certified. PII redaction is best effort, not anonymization.
