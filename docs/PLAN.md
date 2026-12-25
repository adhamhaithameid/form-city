# Form City — Product and Engineering Plan

| Field | Value |
| --- | --- |
| Status | Draft 1, for review by the product owner |
| Date | 2026-12-11 |
| Current version | v0.0.1 (single-file prototype in `prototype/v0.0.1/`) |
| Inputs | v0.0.1 prototype, `docs/research/blueprint-2026-12-11.md`, `docs/research/owner-notes-2026-12-11.md`, `docs/research/prototype-session-2026-12-11.md` |

This document is the single source of truth for scope, architecture, and order of work. Change it before you change direction in code. Each open decision has an ID (for example `Q3`). Answer the IDs in section 14 to move a decision to "Decided".

---

## 1. Product statement

**Form City turns form and spreadsheet results into a city that people explore and share.**

- A dataset is a city.
- A page or section is a district.
- A question is a building.
- An answer option is a unit in that building (a floor stack, a shop, a house).
- The responses are the people who live in, visit, or walk to the units.

Form City is **not** a Google Forms competitor in v1. It reads results that already exist (Google Forms export, CSV, Excel, pasted cells). A form builder comes later, if users ask for it.

### 1.1 Three product principles

1. **Truth before beauty.** Every visual that carries data uses one consistent scale. Decoration never looks like data. Each data visual has an exact number one click away.
2. **Same data, same city.** City generation is deterministic. The same dataset and the same settings always produce the same city. Random variety comes from a seed, not from `Math.random()`.
3. **Local-first.** The browser parses, computes, and renders. A server only stores published snapshots and checks permissions.

### 1.2 Who uses it first

| Audience | Job to be done | Priority |
| --- | --- | --- |
| University clubs and event organizers | Share event feedback with members | 1 |
| Students and researchers | Present survey results in a talk or a report | 1 |
| Teachers | Show class poll results | 2 |
| UX researchers | Present user research findings | 2 |
| Small businesses | Show customer feedback | 3 |

Start with E-JUST clubs and student researchers. They are easy to reach, and they have real datasets.

---

## 2. What changed from the earlier blueprint

The blueprint in `docs/research/` is a good base. This plan keeps most of it. These are the differences:

| Topic | Blueprint | This plan | Reason |
| --- | --- | --- | --- |
| Backend choice | Cloudflare or Supabase | **Cloudflare (Workers + D1)** (R2 dropped, ADR-0007) | Local-first needs only small snapshots. No accounts are needed for the first share feature. |
| Accounts in first share release | Not clear | **No accounts.** The owner gets a secret edit token. | Accounts add weeks. Unlisted links are enough to validate sharing. |
| Building look | One tower type | **Archetypes** (house, store, mall, tower, skyscraper, plaza) from rules | Owner request. See section 6. |
| Data encoding | Height = count | **Height channel is global and separate from archetype** | Archetypes must not change how a number looks. |
| Life layer | Not present | **People, vehicles, trees, sun and moon** | Owner request. See section 7. |
| Text answers | Keyword counts | **Keyword counts in v1, AI themes as opt-in later** | AI sends raw text to a provider. This needs consent. |
| Explore modes | Orbit camera | **Camera mode system** (orbit, drone, bird, walk, vehicle) | Game modes come later. The camera interface must allow them from the start. |
| Code layout | One app | **Monorepo: pure TS engines + SvelteKit app** | Engines are testable without WebGL. They can run in Web Workers. |

---

## 3. System architecture

### 3.1 Pipeline

The product is one pipeline. Each stage is a pure function with a versioned output type.

```
Source ──▶ RawTable ──▶ Dataset ──▶ Aggregates ──▶ CitySpec ──▶ Scene
 (file,     (rows of     (typed       (counts,       (layout,      (Three.js
  paste,     strings)     questions,   shares,        archetypes,   objects,
  sheet)                  sections)    themes)        agents, seed) GPU)
 └──── importers ────┘└─ normalize ─┘└── analyze ──┘└─ generate ──┘└ render ┘
       Web Worker        Web Worker     Web Worker     Web Worker     main thread
```

- **Published snapshot = `Aggregates` + `CityConfig`.** A viewer regenerates `CitySpec` locally. Raw rows stay on the owner's device by default.
- `CitySpec` is plain JSON. You can snapshot-test it. You can render it with a different renderer later (2D map, image export).

### 3.2 Repository layout

```
form-city/
├── apps/
│   ├── web/                 SvelteKit + Threlte app (UI, renderer)
│   └── worker/              Cloudflare Worker (milestone 5, empty until then)
├── packages/
│   ├── core/                RawTable, Dataset, Aggregates: importers, type detection, analytics
│   ├── city/                CitySpec generator: layout, archetypes, agents, seeded RNG
│   ├── themes/              City themes and building kits as data (JSON + types)
│   └── ai/                  Text theming interface and providers (milestone 6)
├── fixtures/                Real-shaped test files: Google Forms CSV, XLSX, Arabic data
├── prototype/v0.0.1/        Frozen prototype. Do not edit.
└── docs/
    ├── PLAN.md              This file
    ├── decisions/           ADRs: one file per architecture decision
    ├── business/            Positioning, audience, pricing, growth (index)
    └── research/            Inputs and interview notes
```

- Package manager: `pnpm` workspaces.
- Language: TypeScript `strict` everywhere.
- `packages/core` and `packages/city` must not import Three.js, Svelte, or browser APIs. This rule keeps them testable in Node and usable in Web Workers.

### 3.3 Technology

| Area | Choice | Note |
| --- | --- | --- |
| App | SvelteKit (Svelte 5), TypeScript, Tailwind CSS | Static adapter for milestones 1–4 |
| 3D | Three.js + `@threlte/core` + `@threlte/extras` | Use the current Threlte packages, not the old `threlte` package |
| UI primitives | Bits UI | Accessible menus, dialogs, popovers |
| CSV | PapaParse in a Web Worker | Streaming for large files |
| Excel | SheetJS (`xlsx`) in a Web Worker | Read the first sheet; let the user pick other sheets |
| Local storage | IndexedDB through `idb` | Projects, raw tables, settings |
| Tests | Vitest (unit, snapshot), Playwright (E2E, visual) | |
| Hosting | Cloudflare Workers static assets | Same platform as the share API later |
| Share storage | D1 (snapshots and metadata, ADR-0007) | Milestone 5 |
| CI | GitHub Actions | lint → typecheck → unit → build → E2E |
| Errors and analytics | Sentry, PostHog | Never send data contents, tokens, or answers |

Pin each dependency to its latest stable version on the setup day. Record the versions in `docs/decisions/ADR-0002-stack.md`.

---

## 4. Data model

### 4.1 Core types (`packages/core`)

```ts
type QuestionKind = 'single' | 'multi' | 'scale' | 'number' | 'text' | 'date';

interface Dataset {
  id: string;
  title: string;
  questions: Question[];
  sections: Section[];              // districts
  responseCount: number;
  source: { kind: 'csv' | 'xlsx' | 'paste' | 'sheet'; name: string };
  timestampColumn?: number;         // kept for the timeline; not a question
  schemaVersion: 1;
}

interface Section { id: string; title: string; questionIds: string[] }

interface Question {
  id: string;                       // stable: hash of column title + index
  title: string;
  kind: QuestionKind;
  kindSource: 'detected' | 'user'; // the user can correct the detection
  columnIndex: number;
}

interface Aggregates { schemaVersion: 1; datasetId: string; responseCount: number; questions: QuestionAggregate[] }

interface QuestionAggregate {
  questionId: string;
  answered: number;                 // non-empty responses
  options: OptionAggregate[];       // ordered: by count, or natural order for scale
  stats?: { mean?: number; median?: number; min?: number; max?: number };
  themes?: ThemeAggregate[];        // text only, from keywords or AI (not built yet: M3 and M6)
}

interface OptionAggregate {
  id: string;
  label: string;
  count: number;
  share: number;                    // count / answered, 0..1 (multi can sum > 1)
  isOther?: boolean;
}
```

### 4.2 Rules for the analytics engine

1. Skip known meta columns: timestamp, email, response ID. Keep the timestamp for the timeline feature (section 7.5).
2. Type detection gives a **suggestion**. The import wizard shows it, and the user can change it.
3. Long tail: keep the top `N` options (default 8). Merge the rest into "Other". A person counts once in "Other", even if they picked two merged options.
4. **Small-group protection:** when you publish, hide any option with a count below `k` (default 3). Show all hidden options as one entry, "Hidden for privacy", at the end. Small counts can identify people.
5. All cell values are untrusted text. Render them with text nodes only. Never execute or evaluate them (formula injection, XSS).

---

## 5. City generation (`packages/city`)

### 5.1 Inputs and output

```ts
generateCity(aggregates: Aggregates, dataset: Dataset, config: CityConfig): CitySpec
```

- `CityConfig`: seed, layout mode, scale mode, district grouping, theme ID, agent density.
- `BuildingKit`: the archetype rules and part catalog (section 6). It is data, not code.
- `CitySpec`: districts, roads, lots, buildings with parts and transforms, agent paths, props, legend.

### 5.2 Determinism

- Use one seeded PRNG (for example `mulberry32`).
- Derive a child seed per item: `seed(cityseed, districtId, questionId)`. If the user adds one question, the other buildings do not change.
- A "Shuffle" button changes the city seed only.
- Stability holds for **appended** questions and sections. Inserting a question shifts the later buildings in its district and changes their ids (an id is a hash of the title and the column index).

### 5.3 Layout

- v1 (ADR-0008): one lot is one city block with a road on each side. A district is 2 lots wide, in form order, and grows along z only. Three districts stand in a row, with one lot of park between them. Lots have a **fixed size**. A fixed size is the only way to meet M2 criterion 2: if lots followed the largest building, one tall new building would resize the whole district.
- v2: organic layout. Districts become blocks around a main road. Large districts get more blocks. Use a simple treemap (squarified) for district areas, then roads on the cell borders.
- The layout never uses data to place buildings at a "better" or "worse" position. Order inside a district follows the form order.

### 5.4 Scale (the truth layer)

- **One global scale per city.** Default: `floors = round(share × MAX_FLOORS)` with `MAX_FLOORS` = 25, so 1 floor = 4 percent. An option with no answers has 0 floors. Any other option has at least 1 floor.
- Scale modes: `share` (default, compares questions fairly) and `count` (compares raw volume; answers per floor = `ceil(responses / 25)`, never the largest count in the city, so a new question cannot resize old buildings). The legend always states the mode, for example "1 floor = 4% of answers".
- An archetype changes the shape and footprint of a building. It never changes the floors-per-percent value.

---

## 6. Building archetypes and the building kit

This section answers the owner request: home, store, mall, skyscraper, and more, from designer rules.

### 6.1 Two dimensions

An archetype comes from two independent inputs:

- **Family** = the question kind. It tells the viewer what type of question this is.
- **Model** = the height of each answer (ADR-0008). In the residential family, 1 to 3 floors is a house, 4 to 8 an apartment block, 9 to 16 a tower, and more is a skyscraper.
- **Tier** = the question size (answered count and number of options). It changes only the site around the answers.

The answer share stays on the global height scale (section 5.4).

### 6.2 Mapping (decided, `Q1`)

The columns S to XL name the four models of each family. The floors of an answer pick the model. The tier table below picks the site.

| Question kind | Family | Unit = one option | Tier S | Tier M | Tier L | Tier XL |
| --- | --- | --- | --- | --- | --- | --- |
| single choice | Residential | One tower in a cluster | Houses | Apartment block | Tower | Skyscraper |
| multi choice (checkboxes) | Commercial | One shop | Kiosk row | Store | Shopping street | Mall |
| scale / rating | Civic | One step of a terrace | Small steps | Terrace | Amphitheater | Stadium |
| number | Industrial | One bin = one silo | Shed | Warehouse | Factory | Port |
| text | Public space | One theme = one stall or sculpture | Garden | Plaza | Market | Park |
| date | Transit | One period = one platform | Bus stop | Station | Terminal | Airport |

Tier thresholds are config, not code:

| Tier | Answered count | Options |
| --- | --- | --- |
| S | < 30 | any |
| M | 30–199 | any |
| L | 200–999 | or > 8 options |
| XL | ≥ 1000 | or > 12 options |

### 6.3 Building kit (how you design the presets)

You design parts. The generator assembles them. You do not design one fixed model per floor count.

```
BuildingKit
└── archetype "residential.tower"
    ├── footprint rule      size per unit, gap, padding, max units per row
    ├── parts               base, body segment (1 floor), setback, roof, crown, details
    ├── variants            3–6 roofs, 2–4 facades, 2 color treatments
    ├── growth rule         how floors stack: straight, setback every N floors, taper
    └── decoration slots    balcony, sign, antenna, rooftop garden (seeded on/off)
```

- Phase A (milestone 3): parts are procedural boxes and simple shapes in code. Fast to iterate. The kit is code until phase B (ADR-0005).
- Phase B (only for special models that code cannot make well, decided 2026-12-23): low-poly glTF models from Cinema 4D. One `.glb` file per archetype family. Each part has named nodes, for example `body_floor`, `roof_a`, `roof_b`.
- Rendering uses `InstancedMesh` per part type. One draw call per part type, not per building.
- The kit is a JSON file in `packages/themes`. You can add an archetype without a code change.

### 6.4 Component presets (UI)

The UI design system has the same idea: tokens first, then components, then presets.

- Tokens: color (light and dark), type scale, spacing (8 px grid), radius (8/12/16), elevation, motion durations.
- Components: panel, sheet, chip, stat, bar row, legend, toolbar, command palette, import wizard step.
- Presets: "Minimal", "Night city", "Print" (high contrast, no shadows, for screenshots in reports).
- Source of truth: Figma file → exported tokens JSON → Tailwind theme. Do the Figma file in milestone 0.

---

## 7. Life layer: people, vehicles, trees, sun and moon

### 7.1 People and vehicles (data)

- People are the responses. One person = `k` responses. The generator picks `k` so that the total stays inside the budget: 2,000 agents on desktop, 400 on mobile.
- The legend always shows the ratio, for example "1 person = 5 responses".
- Each agent walks from a street entry point to the unit of the answer it represents. Agent count per unit is proportional to the option count.
- Multi-choice questions: one response can send people to more than one shop. This shows correctly that shares add up to more than 100%.
- Vehicles (cars, bicycles) are decoration in v1. They never carry data. Later, they can show a second metric if the owner decides (`Q4`).
- Rendering: one `InstancedMesh` for bodies, with a shader for walk cycles. Paths come from `CitySpec`. The GPU animates positions along the path. No physics.

### 7.2 Trees and props (decoration)

- Trees, benches, lamps, and parked cars are decoration only. They use the seed. They never use data.
- They use desaturated colors and no labels, so they do not look like data.
- Density setting: off, low, normal. Default "low" on mobile.

### 7.3 Sun and moon = light and dark mode

| Mode | Light source | Sky | Windows | Shadows |
| --- | --- | --- | --- | --- |
| Day (light UI) | Sun, warm, high angle | Light gradient | Off | Long, soft |
| Night (dark UI) | Moon, cool, low intensity | Dark gradient, stars | **On** (emissive) | Faint |
| Dusk (transition) | Both, animated | Blend | Fade in | Blend |

- The UI theme and the sky are one setting. Options: System, Day, Night, and later "Real time" (the user's local clock).
- At night, lit windows can show data: lit windows = share of answers. This is a strong visual. Decide in `Q5`.
- Respect `prefers-reduced-motion`: switch modes with no sun animation.

### 7.4 Performance budget

| Item | Desktop | Mobile |
| --- | --- | --- |
| Frame rate target | 60 fps | 30 fps |
| Draw calls | < 150 | < 80 |
| Agents | 2,000 | 400 |
| Shadow map | 2048 | off or 1024 |
| Time to first city (10k rows) | < 3 s | < 6 s |

An adaptive quality manager lowers agent count, shadows, and pixel ratio when the frame time stays high. A "Lite mode" toggle uses the 2D map renderer (section 8.4).

### 7.5 Timeline (later, from timestamps)

When the dataset has a timestamp column, a timeline slider replays the responses. The city grows over time, and the sun and moon move with the dates. This is a strong demo feature for social media. It is in milestone 8.

---

## 8. Experience and UI/UX

### 8.1 Goals for the new UI

- Simpler than v0.0.1: the city fills the screen. The interface uses small floating controls.
- One clear navigation path: **City › District › Building › Unit**, shown as breadcrumbs.
- Search everything with a command palette (`⌘K` / `Ctrl K`): questions, answers, districts.

### 8.2 Screens

1. **Landing** — one sentence, a live demo city, and one button: "Build your city".
2. **Import wizard** — four steps: Source → Preview columns → Fix types and sections → Generate. The wizard shows detected types as editable chips.
3. **Explorer** (owner and viewer) — full-screen city, breadcrumbs (top left), mode and theme controls (top right), detail sheet (right on desktop, bottom on mobile), legend (bottom left).
4. **Publish dialog** — visibility, privacy check (small groups, personal data columns), link, QR code, embed code.
5. **Shared view** — the explorer, read only, with a small "Made with Form City" link.

### 8.3 Interaction rules

- Hover shows a tooltip with the exact count and share.
- Click enters a building. The rest of the city fades (as in v0.0.1).
- `Esc` goes up one level.
- Each level has a URL: `/c/{shareId}#district-2/question-5`. Viewers can send a link to one building.

### 8.4 Accessibility

- Every 3D view has an equal 2D view: a table view and a flat 2D map.
- Keyboard: arrow keys move between buildings in a district. `Enter` enters a building.
- Screen readers read the detail sheet, not the canvas. The canvas has a text summary.
- Contrast: WCAG 2.2 AA for UI text. Data colors also differ in lightness, not only in hue.
- Arabic: RTL UI support and an Arabic font (IBM Plex Sans Arabic or similar). Labels use `dir="auto"`.

---

## 9. Explore modes (camera system and game)

### 9.1 Camera mode interface (build this in milestone 3)

```ts
interface CameraMode {
  id: 'orbit' | 'drone' | 'bird' | 'walk' | 'vehicle';
  enter(ctx: ModeContext): void;
  update(dt: number, input: InputState): void;
  exit(): void;
}
```

Only `orbit` exists in milestone 3. The interface makes the other modes possible without a rewrite.

### 9.2 Modes (milestone 7)

| Mode | Control | Feel | Data hook |
| --- | --- | --- | --- |
| Orbit | Mouse, touch | Map | Default |
| Drone | WASD + mouse, or two sticks on touch | Free flight, hovers, slow | Fly-through tours of districts |
| Bird | Auto-forward, steer | Fast, glides over roofs | "Flyover" video export |
| Walk | WASD, first or third person | Street level | Enter a building: a room per unit with a big number on the wall |
| Vehicle (car, bike) | WASD | Roads only | Drive between districts |

- Collision: simple boxes from `CitySpec` lots. No physics engine in the first version.
- Game ideas (later, `Q6`): "Find the most popular answer" quests, collectibles per district, guided tours that the owner records.

---

## 10. AI text theming (milestone 6)

### 10.1 What it does

For a text question, the AI groups answers into 3–8 themes. Each theme becomes a stall or a sculpture in a plaza (section 6.2). Each answer belongs to one or more themes.

### 10.2 Design

- **Opt-in per question.** Before the first call, a dialog shows what text leaves the device and to which provider.
- Strip emails and phone numbers before sending.
- Two run options:
  1. **Bring your own key.** The browser calls the provider directly. The key stays in the browser.
  2. **Hosted.** A Worker endpoint calls the provider with the Form City key. This needs rate limits and quotas. It comes after accounts.
- Use structured output (JSON schema): `{ themes: [{ id, label, description }], assignments: [{ rowIndex, themeIds }] }`.
- Batch answers (for example 200 per call), then merge themes in a final call.
- Save the result in `Aggregates.themes` with the model name, prompt version, and date. The result does not change when someone opens the city.
- The owner can rename, merge, and split themes. User edits win over AI output.
- Provider interface in `packages/ai`, so you can switch models. Start with one provider.
- Evaluation: a fixture set of 3 text questions with human-labeled themes. Track agreement before you change a prompt.

---

## 11. Sharing, security, and privacy (milestone 5)

### 11.1 Flow

1. The owner clicks **Publish**.
2. The browser builds a snapshot: `Aggregates` + `CityConfig` + theme ID. No raw rows by default.
3. The browser posts the snapshot to the Worker (ADR-0006). The Worker validates it and stores it in D1.
4. (Merged into step 3.)
5. The Worker returns `shareId` (random, 128-bit, URL-safe) and an `editToken` (random, stored as a hash in D1).
6. The browser stores the `editToken` in IndexedDB and offers a "Save recovery link" action.
7. A viewer opens `/c/{shareId}`. The browser downloads the snapshot and generates the city locally.

### 11.2 D1 tables (first version)

```sql
CREATE TABLE cities (
  share_id        TEXT PRIMARY KEY,
  title           TEXT NOT NULL,
  visibility      TEXT NOT NULL CHECK (visibility IN ('unlisted','public')),
  current_version INTEGER NOT NULL,
  edit_token_hash TEXT NOT NULL,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE TABLE city_versions (
  share_id    TEXT NOT NULL REFERENCES cities(share_id),
  version     INTEGER NOT NULL,
  body        TEXT NOT NULL,  -- snapshot JSON, max 1.5 MB (ADR-0007)
  bytes       INTEGER NOT NULL,
  sha256      TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  PRIMARY KEY (share_id, version)
);
```

### 11.3 Threats and controls

| Risk | Control |
| --- | --- |
| Raw data leaks | Publish aggregates only. Raw publish needs a separate, explicit choice (later). |
| Small groups identify people | `k`-threshold (section 4.2) and a privacy check in the publish dialog |
| Personal data columns (email, phone, name) | Detect and exclude by default. Show a warning. |
| Guessable links | 128-bit random IDs. Unlisted is not private: the dialog says so. |
| Unauthorized edits | `editToken` checked by hash in the Worker |
| Abuse | Size limit (1.5 MB snapshot), daily create cap, storage guard, rate limit per IP, quotas |
| XSS through labels | Text nodes only, sanitize OG image text |
| Secrets in the frontend | AI keys only in Worker secrets |

---

## 12. Milestones

Each milestone ends with a tagged release and a saved artifact or preview deployment. Version numbers follow `0.MILESTONE.PATCH` until v1.0.

Estimates are in **focused hours**. Your available hours per week decide the calendar (`Q2`).

| # | Milestone | Main output | Estimate | Release |
| --- | --- | --- | --- | --- |
| 0 | Foundations | Repo, CI, ADRs, design tokens in Figma, fixtures | 12–16 h | v0.1.0 |
| 1 | Data core | Importers, type detection, aggregates, tests | 20–28 h | v0.2.0 |
| 2 | City engine v1 + new UI | CitySpec, orbit, explorer UI, wizard, table view, IndexedDB | 35–45 h | v0.3.0 |
| 3 | Archetypes + day and night | Building kit phase A, sun and moon, camera mode interface | 30–40 h | v0.4.0 |
| — | **Validation gate** | 10 interviews and 5 usability tests with real datasets | 10–15 h | — |
| 4 | Life layer | People agents, trees and props, glTF kit phase B, quality manager | 30–40 h | v0.5.0 |
| 5 | Share | Worker, D1, publish dialog, shared view, OG image, QR, embed | 25–35 h | v0.6.0 |
| 6 | AI text theming | BYO key flow, structured output, theme editor, eval set | 20–30 h | v0.7.0 |
| 7 | Explore modes | Drone, bird, walk, vehicle | 35–50 h | v0.8.0 |
| 8 | Growth | Timeline replay, gallery, accounts, Google Sheets, pricing | open | v0.9.0+ |

### 12.1 Milestone 0 — Foundations (detail)

Acceptance criteria:

1. `pnpm install && pnpm dev` runs the SvelteKit app with an empty Threlte canvas.
2. `pnpm test`, `pnpm lint`, `pnpm typecheck` pass in CI on every pull request.
3. `packages/core` and `packages/city` exist with one passing test each.
4. ADR-0001 (local-first), ADR-0002 (stack and versions), ADR-0003 (Cloudflare for share) are written.
5. `fixtures/` has at least: one real Google Forms CSV export, one XLSX, one Arabic dataset, one dataset with 10,000 rows.
6. A Figma file has tokens (color, type, spacing, radius) for light and dark modes.

### 12.2 Milestone 1 — Data core (detail)

Acceptance criteria:

1. CSV (comma, semicolon, tab, UTF-8 with and without BOM), XLSX, and pasted cells import correctly.
2. Type detection is correct on all fixtures. Unit tests cover each kind and the edge cases (empty cells, "Other" text, numbers with commas).
3. Parsing a 10,000-row file runs in a Web Worker and does not block the UI.
4. `Aggregates` output has snapshot tests.
5. Coverage of `packages/core` ≥ 90 %.

### 12.3 Milestone 2 — City engine v1 and new UI (detail)

Acceptance criteria:

1. `generateCity` is deterministic. A test generates the same city twice and compares the JSON.
2. Adding one question does not move other buildings (test).
3. The explorer has breadcrumbs, `⌘K` search, the detail sheet, legend, and table view.
4. The import wizard lets the user fix question types and sections.
5. Projects persist in IndexedDB and survive a reload.
6. A `.formcity` export file (JSON) opens on another device.
7. Playwright visual tests cover the overview and one building view.

---

## 13. Validation plan

Do this between milestone 3 and milestone 4. **Changed 2026-12-23 by the owner:** build the new look first (wave 1), test it with 5 people, then start the life layer.

1. Interview 10 people who make surveys (clubs, researchers, teachers). Ask how they collect, analyze, and present results today. Do not show the city first.
2. Give 5 of them the v0.4 build with their own data. Watch them. Do not help.
3. Measure:
   - Time to first city (target: under 2 minutes with their own file).
   - Can they answer "What was the most common answer to question X?" in under 20 seconds?
   - Do they want to share it? With whom?
4. Write the results in `docs/research/interviews.md`.
5. Decide: continue as planned, change the audience, or change the metaphor.

Key metrics after launch: import success rate, time to first city, publish rate, views per city, viewer-to-creator rate, returning creators.

---

## 14. Open decisions for the owner

Answer each item. Then this plan moves to Draft 2.

| ID | Question | Default if no answer |
| --- | --- | --- |
| Q1 | Do you accept the archetype mapping in 6.2? | **Decided 2026-12-23:** yes, with a change. The answer height picks the model, and the question size picks only the site (ADR-0008). |
| Q2 | How many focused hours per week can you give Form City? | 8 h (default taken 2026-12-23) |
| Q3 | Repo visibility: private until v0.4, then public? | **Decided 2026-12-11:** public from the start |
| Q4 | Do vehicles carry data, or are they decoration only? | **Decided 2026-12-23:** decoration only |
| Q5 | At night, do lit windows show share of answers? | **Decided 2026-12-18:** yes |
| Q6 | Is the game a separate product mode, or features inside the explorer? | **Decided 2026-12-23:** features inside the explorer |
| Q7 | App name and domain: "Form City" or another name? | Form City (default taken 2026-12-23). The domain needs the owner. |
| Q8 | Arabic UI at launch, or English first? | **Decided 2026-12-23:** the app has 35 languages (ADR-0013). Before, on 2026-12-18: English first. |
| Q9 | AI provider for milestone 6? | One provider, BYO key first (default taken 2026-12-23: Claude, ADR-0011) |
| Q10 | Low-poly art style: flat colors (like v0.0.1) or textured? | **Decided 2026-12-23:** the style of the home page, with simpler colors. All models are real 3D geometry. |
| Q11 | May the app show buildings that carry no data? | **Decided 2026-12-23:** no. Streets, parks, and trees fill the space. |
| Q12 | How far inside a building does the first-person view go? | **Decided 2026-12-23:** one lobby per question and one floor per answer |
| Q13 | May the app draw frames all the time, for people and cars? | **Decided 2026-12-23:** yes. At most 30 frames each second, and a switch in the settings (ADR-0010). |

---

## 15. Risks

| Risk | Effect | Response |
| --- | --- | --- |
| 3D looks good, but people cannot read the data | No retention | Truth layer, table view, usability tests before the life layer |
| Scope grows (game, AI, collaboration) | Nothing ships | Milestone gates. No work on milestone N+2 before N ships. |
| Mobile performance | Bad first impression | Budgets in 7.4, Lite mode, test on a low-end phone each milestone |
| Part-time schedule | Long gaps lose context | Small pull requests, CHANGELOG, this plan updated after each milestone |
| Privacy incident with published data | Trust loss | Aggregates only, `k`-threshold, privacy check before publish |
