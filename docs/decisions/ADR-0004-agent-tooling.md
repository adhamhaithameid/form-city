# ADR-0004: Agent tooling (beads, Floorplan, graphify)

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-15 |

## Context

Most work in this repository is done with AI agents across many sessions. Agents lose context between sessions. They need a task list that survives, a map of the code, and a cheap way to find code. The repository has no code yet, so the cost of change is low now.

## Decision

1. **Tasks: beads (`bd`).** A local task tracker with blocking links. Agents run `bd ready` to find work. It replaces markdown TODO lists.
2. **Map: Floorplan.** A Claude Code plugin that draws an interactive map and runs a health check. It writes only to `floorplan/`, which git ignores.
3. **Index: graphify.** Builds a code graph from the AST with no API cost. Agents query it before they grep. Output is in `graphify-out/`, which git ignores.
4. Hooks are portable (`command -v ... || true`). A contributor without the tools sees no error.
5. No tool may commit or push. Beads git hooks stay off. `bd init` ran with `--skip-hooks --skip-agents`.

## Consequences

- Issues live in a local Dolt database, not in git. A second machine needs `bd dolt push` and a clone. Until then, `docs/PLAN.md` stays the shared record of scope.
- The code index covers only code. It knows little about `docs/` until semantic extraction runs (needs an LLM key).
- Floorplan sends no data to a server by default, but its Ask bar uses the user's own Claude or Codex session.
- Three more tools to keep current. `scripts/tools.sh doctor` finds drift.

## Alternatives rejected

- **GitHub Issues only.** Needs network, and agents handle blocking links poorly. Keep it for outside contributors later.
- **Markdown task files.** Lose dependency order and merge badly.
- **No index.** Agents spend tokens on grep and full file reads as the monorepo grows.

## Rollback

`bd setup claude --remove`, `graphify claude uninstall`, `claude plugin disable floorplan@floorplan --scope project`, then delete `.beads/`, `graphify-out/`, `floorplan/`, and `scripts/tools.sh`.
