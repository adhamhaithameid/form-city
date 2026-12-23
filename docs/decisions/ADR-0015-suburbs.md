# ADR-0015: Buildings outside the city are decoration

| Field | Value |
| --- | --- |
| Status | Accepted (owner request, 2026-12-23: data centres, small houses, all sizes and structures, better roads) |
| Date | 2026-12-23 |

## Context

In the city, a building is a question and its height is data. The owner wants many more buildings. A building that means nothing must never look like an answer.

## Decision

- 30 new models are in `apps/web/src/lib/world/models/structures.ts`. `apps/web/src/lib/city/suburbs.ts` puts them on lots outside the blocks: a village to the south, industry with a data centre to the north, and farms, wind, and sun in the open land.
- They have no sign, no share, no tooltip, and no click. The legend says that everything outside the city is decoration.
- Their place depends only on the size of the city. A test proves that the answers never change them.
- Every lot has a way to a road, and the road to the south joins the streets of the city. `apps/web/src/lib/world/ways.ts` draws all this ground in one mesh.
- A thing far from the camera uses a light version (`*.far`): trees, cars, and lamps.

- The building site (`works.ts`) is a function of the clock. It has the same models in the same order at every time, so one batch can move them.

## Consequences

- The Red Cross sign is protected by law, so the hospital has a blue cross.
- A new model for the suburbs needs a lot in `suburbs.ts`. A test fails if a structure stands nowhere.
