# Roadmap

The order of work from v0.0.1 to v0.8.0. `docs/PLAN.md` holds scope and acceptance criteria. If this file and the plan disagree, the plan wins.
Beads holds the tickets. Run `bd list --parent <epic>` to see one milestone. Run `bd ready` to see what you can start.

## Status on 2026-12-18

Done on `main`:

- M0 foundations: monorepo, CI, fixtures, ADR-0001 to ADR-0004. License (PolyForm Noncommercial 1.0.0) and branch protection on `main` are in place.
- M1 data core: `parseTable`, `buildDataset`, `aggregate`, and Web Worker import.
- M2 city engine: `generateCity`, 3D scene, explorer, import wizard, IndexedDB persistence, `.formcity` files, and table view.
- M3 archetypes (ADR-0005), day and night theme, and camera mode interface.
- XLSX import (the old PR #14 merged long ago).
- Security hardening shipped as v0.0.4 on 2026-12-18 (PR #30): a CSP with generated hashes, input caps, CI action pins, an audit workflow, and the threat model in `docs/security/`. It is deployed to `form-city.pages.dev`.
- v0.0.3 shipped on 2026-12-18: share by file, landing page, command palette, font lab, monitoring, RTL support, changelog page. The owner numbers releases in the `0.0.x` line; the planned `v0.1.0` to `v0.4.0` tags did not happen, and their release tickets carry a note.

In progress:

- Sharing stays manual: the owner decided on 2026-12-18 to download a `.formcity` file and send it. The M5 share engine stays parked on `production` (CLAUDE.md). The old `feat/m5-*` branches predate that decision.

App world (approved by the owner on 2026-12-23):

- The 3D look is decided (ADR-0008). Tickets: `bd list --label app-world`. Models: `docs/specs/world-models.md`.
- Order: wave 1 (looks real), a test with 5 people, wave 2 (alive), wave 3 (walk inside), wave 4 (extras). This replaces the milestone order for M4 and M7.

Built on 2026-12-23, after the owner asked to finish the product:

- The app world (waves 1 to 4), M3 presets, the M4 life layer, M6 AI text themes, and the M7 explore modes.

Not built, and why:

- M0 Figma tokens: the tokens live in `apps/web/src/app.css`. A Figma file needs the owner.
- Validation gate: 10 interviews and 5 sessions need people. The guide is `docs/research/interview-guide.md`.
- M8 accounts, gallery, hosted AI, payments, and Google Sheets: each needs a server, and sharing on `main` stays manual (owner decision, 2026-12-18).
- M8 interface in 35 languages, with Arabic (ADR-0013): done in 0.1.5.

## Order and size

Hours come from `docs/PLAN.md` section 12. Weeks assume the default of 8 focused hours per week (decision Q2).

| Step | Epic | Release | Hours | Tickets | Starts when |
| --- | --- | --- | --- | --- | --- |
| M0 Foundations | `fc-axl` | v0.1.0 | 12–16 | 12 | now |
| M1 Data core | `fc-jev` | v0.2.0 | 20–28 | 16 | M0 released |
| M2 City engine v1 and UI | `fc-xai` | v0.3.0 | 35–45 | 19 | M1 released |
| M3 Archetypes, day and night | `fc-6cf` | v0.4.0 | 30–40 | 15 | M2 released |
| **Validation gate** | `fc-3fo` | none | 10–15 | 5 | M3 released |
| M4 Life layer | `fc-t03` | v0.5.0 | 30–40 | 11 | gate decision made |
| M5 Share | `fc-kdy` | v0.6.0 | 25–35 | 15 | M4 released |
| M6 AI text theming | `fc-jb6` | v0.7.0 | 20–30 | 10 | M5 released |
| M7 Explore modes | `fc-b24` | v0.8.0 | 35–50 | 8 | M6 released |
| M8 Growth | `fc-5z6` | v0.9.0+ | open | 7 | M7 released |

Total through v0.8.0: **217–299 hours**, about **27–37 weeks** at 8 hours per week. This is the plan estimate, not a measurement. Re-check it after M1.

## Critical path

Each arrow is a blocking link in beads.

```
scaffold ─▶ tooling ─▶ CI ─▶ release v0.1.0
  core types ─▶ importers + type detection ─▶ aggregates ─▶ Worker pipeline
    ─▶ generateCity (seed, scale, layout) ─▶ Threlte scene ─▶ explorer ─▶ wizard + IndexedDB
      ─▶ archetypes + day/night + camera interface ─▶ v0.4.0 ─▶ VALIDATION GATE
        ─▶ life layer ─▶ share (Worker, D1) ─▶ AI themes ─▶ explore modes
```

Work off the critical path can run in parallel: ADRs, fixtures, Figma tokens, Blender art, the interview guide.

## Rules for the order

1. No milestone starts before the one before it is released (`CLAUDE.md`). Beads enforces this: the first ticket of each milestone is blocked by the previous release ticket.
2. The validation gate decides M4. If the result says "change the metaphor", write an ADR and re-plan before any life-layer work.
3. A release ticket closes only when every acceptance criterion has a command or a manual check. List what you did not test.
4. Each milestone ends with a low-end phone check (plan section 15) and a preview deployment.

## Needs the owner

These tickets carry the label `needs-owner`. An agent cannot finish them.

| When | What |
| --- | --- |
| Before M0 ends | Choose a license. Turn on branch protection. Give Cloudflare access for the preview deployment. |
| Before M2 | Answer Q8 (Arabic UI at launch): answered, ADR-0013. |
| Before M3 | Answer Q1 (archetype mapping) and Q10 (art style). Q5 (lit windows) can wait until the day and night ticket. |
| Validation gate | Recruit 10 people. Run the interviews and sessions. Make the go or change decision. |
| Before M4 | Answer Q4 (vehicles). Make or hire the Blender art. |
| Before M5 | Answer Q7 (name and domain). Approve the production deploy. |
| Before M6 | Answer Q9 (AI provider). |
| Before M7 | Answer Q6 (game as mode or feature). |

Every open decision is a ticket of type `decision` with a default. If you do not answer in time, the agent takes the default and records it.

## First three sessions

1. `fc-axl.1` scaffold the monorepo, then `fc-axl.2` tooling, then `fc-axl.4` and `fc-axl.5` (ADR-0001 and ADR-0002).
2. `fc-axl.3` CI, the Playwright smoke test, and `fc-axl.7` fixtures.
3. `fc-axl.8` Figma tokens, `fc-axl.6` ADR-0003, hygiene files, then release v0.1.0.

## Main risks

From plan section 15. People may not read the data, scope may grow, mobile may be slow, gaps may lose context, and published data may leak. Controls: the truth layer, the table view, the validation gate, the performance budget, small pull requests, and aggregates-only publishing with a small-group threshold.

## Keep this file current

After each release: update the table, mark the milestone done in `docs/PLAN.md`, and run `bd stats`. If a ticket count changes by more than 3, update the column.
