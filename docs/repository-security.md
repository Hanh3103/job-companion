# Repository security setup

## Current dependency policy

The manifest pins direct dependencies and the repository commits `package-lock.json`, including `pdfjs-dist`. The presence of a version and integrity entry is not provenance verification or vulnerability clearance. `.npmrc` enables exact saves, lockfiles, auditing, and strict TLS, blocks lifecycle scripts by default, and sets `min-release-age=7`. Use npm 11.10.0 or newer so the release-age setting is enforced. The age requirement can delay new security fixes as well as ordinary updates.

Packaging is paused. The earlier hardening pass removed the Forge CLI and package command. `forge.config.cjs` remains a reference, not an active packaging path. Restoring packaging requires a reviewed toolchain, a fresh full dependency audit, and Windows installation testing. Inspect the resolved packaging tree so the previously removed Forge-to-node-gyp/tar dependency path is not inadvertently restored. See [security policy](../SECURITY.md).

## Local setup and checks

Use Node.js 24 to match the Windows verification workflow. Check the installed versions before installing dependencies. From a checkout with the committed lockfile and with authorization to run the checks:

```powershell
node --version
npm.cmd --version
npm.cmd ci --ignore-scripts
npm.cmd run security:audit
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

`security:audit` is `npm audit --audit-level=high`; it includes development dependencies. Review the full output; the threshold is not a claim that lower-severity findings are absent. If a command fails, stop and review the result instead of forcing an upgrade or loosening protections.

Do not regenerate the lockfile for ordinary setup. If an approved dependency change or confirmed lockfile repair is needed, preserve local work, use `npm.cmd install --package-lock-only --ignore-scripts`, review the complete manifest/lockfile diff and resolved tree, then rerun the relevant checks. `npm ci` does not repair a mismatch. Review license, optional/native packages, and provenance separately for a new resolution.

## Dependency installation scripts

The locked install does not execute dependency lifecycle scripts. Launching Electron needs the executable for the locked Electron version; esbuild can also need platform-specific setup. Review the exact package, installed version, and script, then use a narrowly scoped, approved per-package setup step when required. Do not enable all lifecycle scripts. `npm run build` is a source build, not a launch or installer test.

## Repository workflows

- **Build and test:** Pull requests and manual dispatch. The Windows job uses Node.js 24, fails if npm is older than 11.10.0 or the committed lockfile is missing, installs locked dependencies with lifecycle scripts disabled, and runs the high-severity npm audit gate, type checking, tests, and source build. It does not launch Electron or package the app.
- **Security checks:** Pushes to `main`, pull requests, Mondays at 03:00 UTC, and manual dispatch. Separate jobs run Semgrep source analysis, Trivy dependency/configuration scanning, and Gitleaks secret scanning across Git history. The GitHub actions used for checkout/setup are SHA-pinned; this does not pin every scanner container or its rules to an immutable digest.
- **Dependabot:** The committed configuration schedules monthly npm and GitHub Actions version updates with a seven-day cooldown for each ecosystem. These PRs are separate from Dependabot alerts and security updates, which depend on GitHub settings.

The workflows use read-only repository contents permissions and do not persist checkout credentials. Configuration and historical [verification reports](verification/) do not establish a current successful run. Review Actions allowances before dispatching checks.

## GitHub owner settings

Repository files do not enable administrative settings. Review the following in GitHub based on the repository’s visibility and plan:

- Dependency graph, Dependabot alerts, and Dependabot security updates.
- Secret scanning and push protection. Do not assume these are enabled.
- CodeQL default setup for JavaScript and TypeScript, if available.
- Branch rules requiring pull requests and appropriate checks after they have actually run successfully. Block force pushes and branch deletion. For solo maintenance, require checks and manual review without requiring an unavailable independent approver.
- Least-privilege collaborator and integration access, account 2FA, and review of write-capable tokens.

## References

[npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/), [npm configuration](https://docs.npmjs.com/cli/v11/using-npm/config/), and [GitHub repository security](https://docs.github.com/en/code-security/getting-started/quickstart-for-securing-your-repository).
