# Form City

Turn form and spreadsheet results into a 3D city that people explore and share.

- A page or section is a **district**.
- A question is a **building**.
- An answer option is a **unit** in the building. Its height shows its share of answers.
- Responses are the **people** who walk to the units.

## Status

v0.0.1 — single-file prototype. Open `prototype/v0.0.1/index.html` in a browser. It loads Three.js and SheetJS from a CDN.

The prototype can:

- Load a sample survey, a CSV or Excel file, or cells pasted from Google Sheets or Excel.
- Orbit, pan, and zoom. Click a building to enter it and see exact counts.
- Show all results as tables.

## Develop

Needs Node 22 and pnpm. Run `pnpm install`, then `pnpm dev`. Other commands: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`. See `docs/WORKFLOW.md`.

## Documents

| File | Content |
| --- | --- |
| [`docs/PLAN.md`](docs/PLAN.md) | Product plan, architecture, milestones, open decisions |
| [`docs/business/README.md`](docs/business/README.md) | Positioning, audience, competitors, pricing, growth |
| [`docs/research/blueprint-2026-12-11.md`](docs/research/blueprint-2026-12-11.md) | Full product, system design, and business blueprint |
| [`docs/research/owner-notes-2026-12-11.md`](docs/research/owner-notes-2026-12-11.md) | Owner requests and where the plan covers them |
| [`docs/research/prototype-session-2026-12-11.md`](docs/research/prototype-session-2026-12-11.md) | How v0.0.1 was built and tested |
| [`docs/ROADMAP.md`](docs/ROADMAP.md) | Order of work, critical path, what needs the owner |
| [`docs/WORKFLOW.md`](docs/WORKFLOW.md) | Daily loop, agent tools, machine setup |
| [`docs/decisions/`](docs/decisions/) | Architecture decision records |
| [`CHANGELOG.md`](CHANGELOG.md) | Released versions |
| [`CLAUDE.md`](CLAUDE.md) | Rules for AI agents in this repository |

## License

Form City uses the [PolyForm Noncommercial License 1.0.0](LICENSE). The source is available. You may use, copy, and change it for any noncommercial purpose. You may not use it for a commercial purpose. For commercial use, contact the repository owner.
