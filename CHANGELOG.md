# Changelog

All important changes to this project are in this file. Versions follow `0.MILESTONE.PATCH` until v1.0.

## [Unreleased]

### Added

- Owner notes, prototype session notes, and a business overview in `docs/`.
- `AGENTS.md` that points all agents to `CLAUDE.md`.
- Agent tooling: beads task list (seeded from `docs/PLAN.md` section 12), Floorplan map, graphify code index. See `docs/WORKFLOW.md` and ADR-0004.
- `scripts/tools.sh`, pull request template, and `.editorconfig`.

### Changed

- `docs/PLAN.md`: `Q3` is decided. The repository is public from the start.

## [0.0.1] — 2026-12-11

### Added

- Single-file prototype (`prototype/v0.0.1/index.html`), built with Three.js.
- Sample café survey with 248 made-up responses, 12 questions, and 4 sections.
- Import from CSV, TSV, XLSX, and pasted spreadsheet cells. Drag and drop is supported.
- Question type detection: choice, checkboxes, scale, number, and written answers (top words).
- City layout: sections are districts, questions are buildings, and answers are towers of stacked floors. Height equals the share of answers.
- Orbit, pan, and zoom camera. Click a building to fly in and open a detail panel with exact counts.
- Table view as an accessible alternative to the 3D view.
- Light and dark themes from the system setting. Reduced-motion support.

### Known limits

- No saving, no sharing, and no live link to Google Sheets.
- Mobile touch input was not tested.
- XLSX import was not tested with a real file.
