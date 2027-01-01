# Job Companion

Job Companion is an offline Windows desktop app for tracking applications, managing resumes, and preparing for interviews. It requires no account or AI provider.

## What you can do

- Start on Dashboard for saved application totals, upcoming interviews, and open follow-ups. Use Pipeline to search by position, company, or location, combine filters, sort results, and switch between Board and List. New applications default to Backlog. The six stages are Backlog, Resume, Interview, Offer, Rejected, and Discard.
- Open an application to edit its details, schedule interviews, keep notes and follow-ups, and review saved history. In the Resume stage, select a master resume, run a local keyword assessment against saved reviewed text, manage a tailored draft or file, and record the date of an application you already submitted. Recording the date does not submit a file or change the pipeline stage.
- Use the Resume library to manage active and archived masters and application-specific uploads. A master can store LaTeX source, reviewed text, and an original PDF. The separate PDF extraction action creates an editable, best-effort-redacted text draft; review it before saving. LaTeX is not compiled, and PDF extraction does not perform OCR.
- Open an Interview-stage application to track HR, Behavioral, and Technical rounds, keep preparation notes, and write your own STAR answers to built-in or personal questions. The app does not generate answers or submit job applications. Saved job links are displayed as text, not opened.

## Run from source on Windows

1. Use Node.js 24, the version selected by the Windows verification workflow, and npm 11.10.0 or newer. Run `node --version` and `npm --version` to check. The npm minimum is needed to enforce the repository’s seven-day release-age policy.
2. Use the committed `package-lock.json` to install with `npm ci --ignore-scripts`. Direct dependencies are pinned. Do not regenerate the lockfile for an ordinary checkout or enable every install script to get the app to launch.
3. Run `npm run typecheck`, `npm test`, and `npm run build` for source checks. Run `npm run security:audit` for the high-severity dependency audit gate, which includes development dependencies.
4. `npm start` builds and launches Electron. The locked install does not run dependency lifecycle scripts or guarantee that an Electron executable is available. Before launching, review and authorize only the installation steps your platform needs, including binary setup for the locked Electron version if needed. See [repository security setup](docs/repository-security.md#dependency-installation-scripts).
5. Use `npm run dev` to watch source. Renderer rebuilds reload the Electron window without a localhost server; changes to the main, preload, or PDF worker bundles restart Electron. Shared changes follow the bundles that import them. The watcher uses a separate `development` subdirectory under the normal Electron user-data directory, including separate settings and session storage. A newly created development database starts with three clearly labeled fictional job applications. Existing development databases are never reseeded, including after deleting all samples. `npm start` and packaged launches keep normal storage and do not add samples.

There is no packaging command or installer. Packaging is paused under the [security policy](SECURITY.md).

## Local data and safety

`applications.sqlite` lives under Electron’s `userData` directory, normally `%APPDATA%\job-companion` on Windows. The database and saved files are not encrypted by the app. Deletion does not guarantee forensic erasure. Close the app and make a consistent backup before upgrading an existing profile. The current database schema is version 11; see [migration and recovery guidance](docs/database-migrations.md). The app has no backup/restore UI. Do not commit real CVs, keys, or databases.

Position and company are required and limited to 200 characters each. Location is limited to 300, the absolute HTTPS link to 2,048 (no embedded credentials), and each of position requirements and job description to 30,000. Calendar fields keep `YYYY-MM-DD` values. Required languages are Vietnamese, English, Japanese, and Other; there is no custom text field for Other.

PDF extraction runs locally through a bounded worker; redaction can miss personal details. **Open PDF** is different: the app makes a temporary copy of the original, unsanitized PDF and opens it in your system’s default viewer outside Electron. Cleanup is best effort. See the [current PDF trust boundaries](docs/security.md#current-pdf-trust-boundaries).

## Verification

The repository contains automated checks and [historical verification reports](docs/verification/). A result recorded there applies to the scope and revision described in that report, not automatically to the current checkout. This README does not assert a current build, test, audit, or runtime pass.

For manual checks, use fictional data and an isolated profile. Exercise creating, editing, searching, stage changes, unsaved-edit prompts, deletion, restart persistence, and failure recovery. Check keyboard and narrow-window behavior, native pickers, PDF import and external opening, and Interview editing. Packaging and Windows installer checks remain release gates, not available setup steps.

## Documentation

See [current product scope](docs/product.md), [architecture](docs/architecture.md), [feature boundaries](docs/feature-architecture.md), [security requirements](docs/security.md), [contributing](CONTRIBUTING.md), and the [specification index](docs/specs/README.md). Earlier planning snapshots are labeled as historical. Design references guide the implementation; they are not production HTML or evidence of visual parity.
