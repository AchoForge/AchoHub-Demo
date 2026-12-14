# AchoHub — Demo

**The real AchoHub interface, running on a simulated backend in your browser, with synthetic data.**

**Live demo:** https://achoforge.github.io/AchoHub-Demo/

AchoHub is a private, self-hosted administration hub for a freelance professional: job discovery, applications,
agenda, clients, projects, hours, income and wallets, a professional dossier, and the persistent backend of
*Alina Clover*, an AI assistant that works on those records under the owner's supervision. This repository is a
sanitized, frontend-only distribution of AchoHub made for portfolio review. Everything you see is fictional, and
nothing leaves your browser.

![Dashboard](docs/screenshots/dashboard-light.png)

| Simulate Alina activity | Alina's decisions (Dark) | Gremio theme |
| --- | --- | --- |
| ![Simulation panel](docs/screenshots/simulate-light.png) | ![Decision inbox, dark theme](docs/screenshots/decisions-dark.png) | ![Decision inbox, Gremio theme](docs/screenshots/decisions-gremio.webp) |

## What is real and what is simulated

| Real (same code as the private application) | Simulated (demo only) |
| --- | --- |
| React pages, components, layout, navigation, forms and validation messages | The HTTP API: an in-browser mock with the same routes and response shapes, stored in `localStorage` |
| Light, Dark, Automatic and Gremio themes, with their artwork | Alina Clover: a fixed script, not an AI model |
| The autonomy model (ADR 0054) and the decision inbox (ADR 0055) as the owner sees them | AchoBridge (the MCP tool layer): the same permission and policy checks, as plain function calls |
| The original Spanish interface | The English translation: a dictionary layer added for this demo |

There is no server, database, account, API key, AI model, e-mail access, job-board request, payment or analytics.
The built page carries a Content Security Policy with `connect-src 'self'`, so the browser itself refuses any request
to another origin. **Reset demo data** (sidebar) restores the initial state at any time.

## Five-minute walkthrough

1. Open the demo. The intro explains what is simulated. English is the default; **Español (original)** in the sidebar
   switches to the original interface.
2. Click **Alina Clover** (bottom right) to open **Simulate Alina activity**.
3. **A — assessment invitation.** Alina matches the fictional e-mail to the Helio application, adds a timeline event,
   moves the stage to *Assessment* and creates an Agenda task.
4. **B — the same notification again.** The request keys match, so AchoHub answers with the existing records and
   nothing changes.
5. **C — contract offer.** Alina cannot decide this alone: an exception appears in **Alina's decisions** with
   evidence, a recommendation, the reasoning, a priority, a due date and the related application.
6. **D — execution.** Answer the Brightwave decision (*View and decide → Answer*). In **Preferences → Alina's
   autonomy**, press **Pause**, then run *Execute*: AchoHub refuses the write, the outcome is recorded as failed and
   the decision stays available. Resume and run *Execute* again: the follow-up task is created and the decision is
   resolved. Revoking the Agenda write permission (Preferences → AchoBridge) has the same effect.
7. **E — audit and revert.** **Alina's changes** lists every write with before/after values, the reason and the
   evidence reference. Revert one and the previous values come back.

Also worth a look: Discovery (scored job offers, duplicates, sources), the professional dossier, Finance and Wallets
(platform → intermediary → bank transfers with fees and exchange rates), and the Gremio theme in Preferences.

The earlier standalone walkthrough is still available at [`/sandbox/`](https://achoforge.github.io/AchoHub-Demo/sandbox/)
(source in [`sandbox/`](sandbox/)).

## Architecture

```
            Private AchoHub                                     This demo
 ┌──────────────────────────────────┐          ┌──────────────────────────────────────────┐
 │ React UI (client/src)            │──export─▶│ app/src  (allow-listed copy, comments    │
 │                                  │          │           removed)                        │
 │ Node.js API + SQLite             │          │ src/demo/server  (mock API, localStorage) │
 │ AchoBridge (MCP tools for Alina) │          │ src/demo/alina   (scripted Alina)         │
 │ Alina Clover (AI assistant)      │          │ src/demo/i18n    (English layer)          │
 └──────────────────────────────────┘          └──────────────────────────────────────────┘
```

- **AchoHub** keeps the records, enforces the owner's policy, holds the decision inbox and the audit trail.
- **AchoBridge** is the narrow tool interface through which Alina reads and writes. Every write names its area and
  needs the owner's permission (consent) and a sufficient autonomy level; a global pause stops all administrative
  writes. Writes are idempotent by request key.
- **Alina Clover** is the assistant. Routine work within her permissions she does and reports; anything ambiguous or
  personal goes to the owner as a decision. A decision is not its execution: an approved decision still has to pass
  the policy when Alina executes it.
- Autonomy levels per area: **0 Observe**, **1 Propose**, **2 Supervised**, **3 Delegated**. Permissions, pause,
  decisions and execution are separate concepts, and the demo keeps them separate. In the demo these checks only
  guard simulated data in your browser; they are not a security boundary.

### Repository layout

| Path | Contents |
| --- | --- |
| `app/src/` | Reviewed copy of the original frontend (71 allow-listed files), generated by `tools/export-frontend.mjs` |
| `src/App.jsx`, `src/overrides/` | Demo shell (badge, language, reset, intro) and the few replaced components |
| `src/demo/api.js` | Drop-in replacement of the original API client; routes every call to the mock |
| `src/demo/server/` | Mock backend: router, transactions, policy, inbox, applications, agenda, finance, dossier, discovery |
| `src/demo/seed/` | Synthetic seed, created through the mock API itself and dated relative to today |
| `src/demo/alina/` | Scripted scenarios A–E |
| `src/demo/i18n/` | Spanish → English dictionary and DOM translator |
| `sandbox/` | Earlier standalone sandbox, served at `/sandbox/` |
| `tools/` | Export, string extraction and privacy check |
| `test/` | Unit tests of the mock and an end-to-end browser test |

Imports of replaced files are redirected by a small Vite plugin (`vite.config.js`), so the original pages run
unchanged.

## Development

Requires Node.js 22 or newer.

```bash
npm ci
npm run dev            # http://127.0.0.1:5174
npm run build          # static site in dist/ (relative paths, hash routing)
npm run preview        # http://127.0.0.1:4174
```

## Tests

```bash
npm test               # mock API and scenarios A–E (node:test), plus the sandbox state machine
npm run build
npm run check:privacy  # sources and dist/: secrets, private addresses, infrastructure names, unknown hosts,
                       # real e-mail addresses, source maps, env/database files, image metadata
npx playwright install chromium   # once
npm run test:e2e       # every page, themes, persistence, scenarios A–E, pause, revert, reset, language,
                       # no console errors and no request outside the demo
```

The GitHub Actions workflow (`.github/workflows/pages.yml`) runs all of them before publishing `dist/` to Pages.

## Public versus private

The private repository stays private. Only the files listed in `tools/export-frontend.mjs` are copied, and only
after review; their comments are removed during export. Not included: the server, database and migrations, backups,
AchoBridge and its MCP configuration, the Alina Clover plugin and its instructions, deployment and infrastructure
files, the cloud Agenda, Discord and calendar integrations, environment files, documentation and the git history.
Example texts that named real services are replaced during export by rules kept outside this repository. All people,
companies, addresses and records in the demo are invented; web addresses use `example.com`.

## How this was built

AchoHub is designed and directed by its owner, a QA and test-automation professional, and implemented with AI
coding assistants (Claude Code and OpenAI Codex) working from written specifications. The owner sets the
requirements, takes the architectural decisions (recorded as ADRs), reviews the changes and decides what is merged and
deployed. This demo was put together the same way: the owner specified what to show and what must stay private,
Claude Code built the export, the mock backend, the synthetic data, the translation layer and the tests, and the owner
reviewed the result before publication.

## License

No license has been chosen for this repository yet.
