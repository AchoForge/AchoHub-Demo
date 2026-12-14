# AchoHub — AI Operations Sandbox

> Earlier standalone walkthrough, kept as a secondary demo. The main demo is the real AchoHub interface at the root of this site (see the [main README](../README.md)).

**Human-supervised administrative automation, with controlled autonomy and traceable execution.**

A public engineering portfolio demonstration by AchoForge. This standalone browser application illustrates selected design principles from the private AchoHub / Alina Clover project: human oversight, deduplication, explicit decision capture, policy enforcement and auditability.

## Try it

Open [index.html](index.html) locally in a browser (download the repository if needed). No installation, build, account, API key, server or internet connection is necessary. Everything is simulated with synthetic data. Refresh or use **Reset demo** to start again. **Export trace** saves the current simulated state as JSON.

## Suggested walkthrough (about two minutes)

1. Process the assessment notice. The fictional application advances and one before/after audit entry appears.
2. Replay it. The duplicate count increases, but the audit count does not.
3. Review the offer twice. One exception is created and reused; the application remains unchanged.
4. Approve the internal follow-up. The decision becomes pending execution, not resolved.
5. Pause writes, attempt execution and observe the refusal. The decision remains pending.
6. Resume writes, retry execution, and inspect the resulting audit entry and operation trace.
7. Optional: set level 0/1 or revoke domain write consent to explore the authorization boundary.

## Architecture and engineering decisions

The private AchoHub project is an administrative backend for Alina Clover, with a React interface, Node.js server, SQLite persistence and narrowly scoped MCP tools through AchoBridge.

| Component | Responsibility |
| --- | --- |
| Alina Clover | AI-assisted reasoning and administrative workflows |
| AchoBridge | Controlled interface to administrative tools |
| AchoHub | Persistent records, policy enforcement, decision inbox and audit |

The key principle is to separate the assistant's proposed action, the owner's decision, the effective authorization and the execution result.

- **Deduplication:** repeated inputs should not duplicate business records or pending decisions.
- **Autonomy:** observation and proposal levels do not permit covered domain writes. Supervised and delegated levels still require consent.
- **Human oversight:** exceptions requiring judgment are kept separate from routine work.
- **Execution safety:** a recorded decision cannot override revoked consent or an administrative pause.
- **Auditability:** successful domain changes record before/after values and a reference; failed operations and read-only work belong in the operation trace.
- **Concurrency:** revision checks reject stale decisions and execution attempts.

## Scope and limitations

This public sample is independently written in HTML/CSS/JavaScript. It uses an in-memory deterministic state machine and does not contain production source, infrastructure settings, credentials, actual records or real AI calls. It does not reproduce server-side authentication or database guarantees. The operation trace is an illustrative preview, not a claim that the persistent activity journal is deployed. No external actions, messages, contracts or financial transactions are performed.

The project follows an AI-assisted engineering workflow involving human requirements, architectural decisions, implementation, review and testing. This demonstration is intended to illustrate that approach, not to imply that all source code was written manually.

## Verify the simulation

With Node.js 20+ installed, run:

```sh
node --test test.mjs
```

Tests exercise duplicate notices, duplicate exceptions, decision/execution separation, pause/retry, consent and autonomy levels, stale revision, and closed exception replay.

## Repository layout

- `index.html` — self-contained interface, simulation engine and JSON export.
- `test.mjs` — dependency-free tests of the embedded state machine.
- `README.md` — walkthrough, engineering context and limitations.

## Static hosting

The demo is ready for GitHub Pages from the main branch and repository root. No live backend or secrets are needed.

All scenario names, amounts, identifiers and records are synthetic. This sample is a technical portfolio artifact, not a service for processing real data.
