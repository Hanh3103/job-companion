# Repository security setup

## Changes in this hardening pass

Removed @electron-forge/cli and the package script from package.json to stop declaring the observed Forge → rebuild → node-gyp → tar 7 dependency path. The Electron app and development scripts remain. This is not proof that a refreshed dependency tree has no findings: regenerate the lockfile and audit it.

Pinned all remaining direct dependencies to the installed versions in the uploaded lockfile. Versions were not downloaded or independently verified during this change. No package-lock.json was fabricated. Added exact-save defaults and disabled dependency lifecycle scripts by default. Added weekly Dependabot configuration, a security policy, and manually runnable/pull-request checks using SHA-pinned actions with read-only repository permissions and no persisted checkout credentials.

## Required local completion

Preserve any uncommitted work and local lockfile before pulling. Then run these from the repository directory:

```powershell
git pull
npm.cmd install --package-lock-only --ignore-scripts
npm.cmd ci --ignore-scripts
npm.cmd audit
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Stop on a failing command and inspect the output; do not use --force. Review package.json and package-lock.json, confirm the unwanted chain is gone with npm ls tar, then commit the refreshed package-lock.json. A missing lockfile intentionally fails the CI check. npm ci will not repair a mismatched lockfile.

Installation, tests, build, audit, Electron launch, and packaged Windows checks were NOT run as part of this change. The build-and-test workflow runs only for pull requests or manual dispatch; the security workflow additionally runs on pushes to `main`, pull requests, a weekly schedule, and manual dispatch. Neither was started by committing these files. Review GitHub Actions billing/allowances before running them. The build workflow builds source only and does not download an Electron binary through its install script or test the desktop runtime.

## Dependency installation scripts

.npmrc blocks installation lifecycle scripts. Electron normally downloads its executable during installation, and esbuild may need its installation step depending on platform/package availability. Do not globally enable all scripts to work around this. Review the exact locked package and script, then use the installed npm version's per-package approval flow to approve only the required packages. Explicit script execution/rebuild must be scoped and reviewed. Application launch can fail until those reviewed installation steps are completed.

## GitHub owner settings still required

These files do NOT enable administrative settings. In the repository settings, review and enable features supported by its visibility and plan:

- Dependency graph, Dependabot alerts, and Dependabot security updates. The committed dependabot.yml schedules version-update PRs; this is distinct from enabling alerts.
- Secret scanning and push protection. Confirm availability; do not assume the configuration is active.
- CodeQL default setup for JavaScript/TypeScript if available.
- Main-branch rules requiring pull requests and the repository verify check after it has run successfully. Block force pushes and branch deletion. For a solo developer, do not require an independent approval that nobody is available to provide; use manual review and required checks.
- Least-privilege collaborator and integration access, account 2FA, and review of any write-capable tokens.

No branch rules, secret scanning, CodeQL, or Dependabot alert settings were changed through this connection because it exposes no repository-administration operation. These remain manual actions, not completed protections.

## Sources and maintenance

[npm ci](https://docs.npmjs.com/cli/v11/commands/npm-ci/), [npm configuration](https://docs.npmjs.com/cli/v11/using-npm/config/), and [GitHub repository security](https://docs.github.com/en/code-security/getting-started/quickstart-for-securing-your-repository).

Earlier README packaging/latest-tag instructions are superseded by this document and the current manifest. Preserve current security boundaries when restoring packaging; require Windows installation testing and a fresh full dependency audit before sharing builds.
