# CLAUDE.md — instructions for Claude Code in this repo

## Read first

1. `docs/PLAN.md` — scope, architecture, milestones, acceptance criteria. It is the source of truth.
2. `CHANGELOG.md` — what shipped.
3. `docs/decisions/` — architecture decisions (ADRs). Do not go against an ADR without a new ADR.
4. `docs/ROADMAP.md` — order of work and what needs the owner.
5. `docs/WORKFLOW.md` — the daily loop and the three agent tools (beads, Floorplan, graphify).
6. `docs/research/` and `docs/business/` — inputs, owner notes, and business context. Read when a task needs them.

## Current state

- Version: v0.0.1 tag. No release since. `main` holds M0 foundations, the M1 data core (`packages/core`), the M2 city engine (`packages/city`), and a first 3D scene (`apps/web`).
- Not done: M0 Figma tokens, license, branch protection, deploy. M1 XLSX import and Worker. Most of M2 (explorer, wizard, UI, persistence). Run `bd ready` for the task list.
- The owner approved starting M1 and M2 before the M0 release. Releases still go in order: v0.1.0, then v0.2.0, then v0.3.0.
- Otherwise, do not start a milestone before the one before it meets its acceptance criteria.

## Rules

- `prototype/` is frozen. Read it for ideas. Do not edit it.
- `packages/core` and `packages/city` are pure TypeScript. No Three.js, Svelte, DOM, or `window` imports there.
- City generation must be deterministic. Use the seeded RNG in `packages/city`. Never use `Math.random()` in generation code.
- Data encodings use one global scale (`docs/PLAN.md` section 5.4). Archetypes change shape, never the floors-per-percent value.
- Treat every imported cell as untrusted text. Render with text nodes. No `{@html}` with user data.
- Never log or send dataset contents, answers, share tokens, or API keys to Sentry, PostHog, or the console in production.
- Secrets live only in Cloudflare Worker secrets. Never in `apps/web`.

## Workflow

- Package manager: `pnpm`. Commands: `pnpm dev`, `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm test:e2e`.
- One feature per branch and pull request. Small pull requests.
- Agents commit or push only when the owner asks. No tool may commit for you (`bd init` did once; its hooks are off).
- Commit messages: Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`).
- Add or update tests with each change in `packages/`.
- After a milestone: update `CHANGELOG.md`, tag the release (`v0.N.0`), and mark the milestone done in `docs/PLAN.md`.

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
