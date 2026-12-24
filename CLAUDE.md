# CLAUDE.md — instructions for Claude Code in this repo

## Read first

1. `docs/PLAN.md` — scope, architecture, milestones, acceptance criteria. It is the source of truth.
2. `CHANGELOG.md` — what shipped.
3. `docs/decisions/` — architecture decisions (ADRs). Do not go against an ADR without a new ADR.
4. `docs/WAY-TO-1.0.md` — owner decisions, order of work, and open questions.
5. `docs/WORKFLOW.md` — the daily loop and the three agent tools (beads, Floorplan, graphify).
6. `docs/research/` and `docs/business/` — inputs, owner notes, and business context. Read when a task needs them.

## Current state

- Version 0.9.3 (tag `v0.9.3`). Every pull request is one release: run `pnpm release:next <weight 1-5>` on the branch (`docs/WORKFLOW.md`). Run `bd ready` for the task list.
- Done: M0 foundations, M1 data core, M2 city engine and UI, M3 archetypes (phase A), day and night, camera mode interface, timeline replay, command palette, What's new page. Inter is the only font. The home page is a 3D night city teaser.
- Form City is a viewer: no function edits the data of a survey (owner decision, 2026-12-24).
- The picture must stay sharp: `quality.ts` finds the level before the city shows, and a computer with a graphics card keeps 70% of the pixels or more.
- Sharing is manual: the owner downloads a `.formcity` file and sends it (owner decision, 2026-12-18). Do not build server sharing on `main`.
- The Cloudflare share engine (Worker, D1, link previews) is parked on branch `production`. History and return steps: `docs/history/cloudflare-sharing.md`.
- Branch `production` holds production sites, production databases, and deploy configuration.
- Also done: life layer, explore modes, presets, AI text themes (`packages/ai`, ADR-0011), results-only sharing, flat map, weather, and the land around the city, which has no end (ADR-0010, ADR-0020).
- The interface has 35 languages. A new text goes through `t()`, and needs all translations: `node apps/web/scripts/messages.mjs` (ADR-0013).
- The plan and the open questions: `docs/WAY-TO-1.0.md`. What only the owner can do: `docs/OWNER-GUIDE.md`.
- There is no Figma: `apps/web/src/app.css` is the design. Not done: the 10 interviews, accounts, gallery, hosted AI, payments (the owner wants none now, ADR-0017), Google Sheets link.
- The 3D look is decided (ADR-0008, owner decision, 2026-12-23). The app has its own 3D library in `apps/web/src/lib/world` (see it at `/studio`). Do not change the home page for the app. Screen inventory: `docs/specs/app-ui.md`. Words: `CONTEXT.md`. Models: `docs/specs/world-models.md`.
- License: PolyForm Noncommercial 1.0.0 (`LICENSE`).

## Rules

- `prototype/` is frozen. Read it for ideas. Do not edit it.
- `packages/core`, `packages/city`, and `packages/ai` are pure TypeScript. No Three.js, Svelte, DOM, or `window` imports there.
- City generation must be deterministic. Use the seeded RNG in `packages/city`. Never use `Math.random()` in generation code.
- Data encodings use one global scale (`docs/PLAN.md` section 5.4). Models change shape, never the floors-per-percent value.
- Treat every imported cell as untrusted text. Render with text nodes. No `{@html}` with user data.
- Only `packages/ai/src/anthropic.ts` may send survey text, and only after the consent dialog (ADR-0011).
- Never log or send dataset contents, answers, share tokens, or API keys to Sentry, PostHog, or the console in production.
- Secrets live only in Cloudflare Worker secrets. Never in `apps/web`.

## Workflow

- Package manager: `pnpm`. Commands: `pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test:e2e`. `pnpm check` runs every local gate (ADR-0009).
- One feature per branch and pull request. Small pull requests.
- Agents commit or push only when the owner asks. No tool may commit for you (`bd init` did once; its hooks are off).
- Commit messages: Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`).
- Add or update tests with each change in `packages/`.
- After a milestone: mark it done in `docs/PLAN.md`. The merge to `main` makes the tag and the GitHub release.

## Writing style

- Docs, commit messages, and PR text use ASD-STE100 Simplified Technical English: sentences of 25 words or fewer, active voice, no idioms, no contractions.
- Product UI copy and code identifiers are out of scope for that rule.

## Be honest about tests

When you report work, list what you ran and what passed. List what you did not test. Do not claim a feature works without a test or a manual check.

## Agent tools

Details are in `docs/WORKFLOW.md` and `docs/decisions/ADR-0004-agent-tooling.md`.

- **Tasks: beads (`bd`).** Track repository work with `bd`, not markdown TODO lists. Start with `bd ready`. Claim with `bd update <id> --claim`. Close with `bd close <id>`. Run `bd prime` for the full command list.
- **Map: Floorplan.** Ask "Make me a floorplan of this app" or "Update the floorplan". Output goes to `floorplan/` and stays out of git.
- **Index: graphify.** For code questions, run `graphify query "<question>"` before you grep. After you change code, run `scripts/tools.sh index`.
- Run `scripts/tools.sh doctor` if a tool seems broken.
