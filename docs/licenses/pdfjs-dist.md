# PDF.js dependency review

## Scope

The original SPEC-006 dependency review approved adding Mozilla PDF.js through `pdfjs-dist`. The current manifest and committed lockfile both include **6.5.438**. The lockfile records the registry artifact and integrity value; that is not signature/provenance verification, installed-version verification, or a current audit result. The original review was read-only.

## Primary sources inspected

- Official release, published Nov 1, 2026: https://github.com/mozilla/pdf.js/releases/tag/v6.5.438
- API source at that release: https://github.com/mozilla/pdf.js/blob/v6.5.438/src/display/api.js
- Encryption metadata signal: https://github.com/mozilla/pdf.js/blob/v6.5.438/src/core/document.js
- License: https://github.com/mozilla/pdf.js/blob/v6.5.438/LICENSE

The upstream release and source were retrieved read-only. The release number is not a security clearance or proof of npm tarball integrity.

## License and distribution

Upstream uses Apache-2.0. An unmodified copy of its license is included alongside this note. Preserve the installed package's LICENSE, NOTICE, and other required third-party notices when building an installer. Transitive/optional dependencies and their licensing must be reviewed after resolving the actual lockfile; no packaged-distribution approval is claimed.

## Dependency review and verification

For an ordinary checkout, retain the committed lockfile and follow the [locked installation policy](../repository-security.md). For an approved dependency change or lockfile repair, regenerate only under the existing ignore-scripts policy, review the exact version and resolved dependency graph including optional packages, check signatures/provenance where available, and rerun a full dependency audit. Do not force an update or globally enable install scripts.

When authorized, run type checking, tests, the source build, offline/network checks, bounded-input PDF tests, and Windows worker-resolution checks. The [historical verification record](../verification/spec-006.md) is not a current audit or proof of interactive behavior. Packaging remains paused under the [security policy](../../SECURITY.md).

## Application-specific limits

The renderer never receives raw extraction output. The main-side reader accepts only a native-picker-selected bounded PDF and the worker receives bytes, not a URL or renderer path. The parser is used for text only, with external resource fetching denied and no viewer or scripting manager. Parser stdout/stderr is drained without logging; only fixed error reasons and sanitized validated drafts leave the worker.

The import worker has memory and execution limits but is not an OS sandbox. Keep parser advisories under review; PII redaction is best effort, not anonymization.

The separate **Open PDF** action does not use this extraction worker. It sends an original, unsanitized temporary copy to the default OS viewer outside Electron, with best-effort cleanup. See the [PDF trust boundaries](../security.md#current-pdf-trust-boundaries).
