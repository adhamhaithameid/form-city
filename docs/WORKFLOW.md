# Workflow

How work moves from idea to release in Form City. `CLAUDE.md` holds the rules. `docs/PLAN.md` holds the scope.

## Daily loop

1. **Pick.** Run `bd ready`. Take the top item. Run `bd update <id> --claim`.
2. **Branch.** One task, one branch: `feat/<id>-short-name`. Use `fix/`, `docs/`, `chore/` when they fit.
3. **Test first.** Write one failing test in `packages/`. Make it pass. Use skill `tdd`.
4. **Check the map.** Before you change a module, run `graphify query "<question>"`. After the change, run `scripts/tools.sh index`.
5. **Verify.** Run `pnpm check`. It runs every local gate (ADR-0009). Then run `pnpm test:e2e` for the browsers and phones, and `pnpm test:mutation` after a change in `packages/`.
6. **Review.** Use skill `code-review` on the diff. Fix findings.
7. **Land.** Open a pull request with the template. Update `CHANGELOG.md`. Run `bd close <id>`.
8. **End of milestone.** Tag `v0.N.0`. Mark the milestone done in `docs/PLAN.md`. Close the epic.

A large or unclear task: use skill `grilling` first. Found a new task while you work: run `bd create "<title>" --deps discovered-from:<id>`.

## Tools

| Tool | Job | Command | In git? |
| --- | --- | --- | --- |
| [beads](https://github.com/gastownhall/beads) (`bd`) | Task list with blocking links | `bd ready`, `bd show`, `bd close` | Config only. Issues live in a local Dolt database. |
| [Floorplan](https://github.com/haydenschmitty/floorplan) | Interactive map of the app, health check, recent work | Ask "Make me a floorplan of this app" | No. `floorplan/` is ignored. |
| [graphify](https://pypi.org/project/graphifyy/) | Code index for fast agent queries | `graphify query "<question>"` | No. `graphify-out/` is ignored. |

`scripts/tools.sh` wraps them: `index` rebuilds the code index, `tasks` lists ready work, `doctor` checks all tools.

### Use each tool at the right time

- **Starting a session:** the hook runs `bd prime`. Read the task list. Do not re-plan finished work.
- **Understanding code:** `graphify query`, then `graphify explain "<name>"`. Read files only after that.
- **Explaining the app to a person:** ask for a floorplan. Use it for onboarding, demos, and "what breaks if I change this?"
- **Every pull request is one release** (owner decision, 2026-12-23). Run `pnpm release:next <weight>` on the branch. The weight goes from 1 to 5 and is added to the version: 1 or 2 is a small change, 3 is a normal feature or an important fix, and 4 or 5 is heavy and necessary for 1.0.0. Each place holds one digit: 0.5.8 plus 3 is 0.6.1. The script stops before 1.0.0, because only the owner opens the public release. Write the notes in `CHANGELOG.md`. The merge makes the tag and the GitHub release (`release.yml`).
- **Before a release:** run the Floorplan health check. Fix important issues.

## Set up a new machine

```sh
brew install beads                                   # provides bd
uv tool install graphifyy                            # provides graphify
claude plugin marketplace add haydenschmitty/floorplan
claude plugin install floorplan@floorplan
bd init --prefix fc --skip-hooks --skip-agents       # first time only
scripts/tools.sh index && scripts/tools.sh doctor
```

The project `.claude/settings.json` enables Floorplan for this repository only and registers the hooks.

## Supply-chain gate

pnpm blocks packages younger than its release-age gate. When you install a very new package, pnpm writes `minimumReleaseAgeExclude` into `pnpm-workspace.yaml` by itself. Do not keep it. Delete the entry and pin an older version. `pnpm lint` runs `check:gates`, and CI fails if the setting appears. See ADR-0002.

## Beads notes

- Issue IDs look like `fc-axl` (epic) and `fc-axl.1` (child task). Milestone epics block each other in plan order.
- Issues are **not** in git. They sync only when the owner runs `bd dolt push` to the git remote (ref `refs/dolt/data`). Until then they exist on one machine.
- Do not run `bd init` again without `--skip-hooks --skip-agents`. Without them it installs git hooks and commits to git.
- `bd setup claude --project` is already applied. Do not run it again: it re-adds a long block to `CLAUDE.md`.

## Files this workflow adds

| Path | Purpose |
| --- | --- |
| `.beads/` | Beads config. Database files are ignored. |
| `.claude/settings.json` | Floorplan on, session and search hooks. |
| `scripts/tools.sh` | One entry point for the tools. |
| `.github/pull_request_template.md` | Pull request checklist. |
| `.editorconfig` | Same whitespace rules in every editor. |
