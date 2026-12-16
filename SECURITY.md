# Security policy

## Status

This is an experimental, unverified private-pilot application. No release is represented as security-certified or production-ready. An audit without findings does not prove absence of vulnerabilities.

## Reporting a vulnerability

Do not post secrets, personal CVs, exploit details, or real application records in public issues. Use the repository's private vulnerability reporting option if the owner has enabled it; otherwise contact the owner through an established private channel. Rotate any exposed credential immediately rather than relying on deleting the file.

## Contribution requirements

- Use fictional data only. Never commit keys, credentials, CVs, databases, backups, or local environment files.
- Submit pull requests and inspect dependency/lockfile changes. Never force security upgrades without compatibility review.
- Dependencies are pinned to versions from the developer-supplied lockfile, not independently certified as safe. Re-audit and update them regularly.
- Require type checking, tests, build checks, dependency audit, and human review before release.
- Do not weaken Electron isolation, sandboxing, IPC validation, or network restrictions to resolve errors.
- Keep installation lifecycle scripts blocked by default; review narrowly scoped exceptions before explicitly executing any dependency script.

## Limits and follow-up

See [repository hardening](docs/repository-security.md) for required owner settings and local steps. Repository checks do not replace application security review. Packaging is paused until a reviewed toolchain replaces the vulnerable Forge dependency path. The unused forge.config.cjs file is retained as a reference; there is no packaging command or Forge dependency in the manifest.
