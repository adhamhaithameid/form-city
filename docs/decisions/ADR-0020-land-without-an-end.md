# ADR-0020: The land around the city has no end

| Field | Value |
| --- | --- |
| Status | Accepted (owner request, 2026-12-24) |
| Date | 2026-12-24 |

## Context

The owner wants to travel the whole world in each view, and the world must have everything that the real world has. The land of ADR-0010 and ADR-0015 ended about 200 units from the city.

## Decision

- `apps/web/src/lib/city/wilds.ts` makes the land. A net of country roads goes on in every direction, with 320 units between two roads. The net goes round the city, its village, and its industry.
- Between the roads, the land comes in pieces of 160 units: forest, meadow, village, town, farm, lake, mountains, or energy. Wide regions decide which kinds are near each other.
- A piece comes only from its own place in the net. So it is the same when you come back, on every computer. The answers never change it (ADR-0015).
- Only the pieces inside 430 units exist. The haze hides what comes and goes. One batch draws all of them.
- The ground is one disc that follows you. Its shader knows the roads. It gets the eight nearest lakes as numbers.
- `terrain.ts` gives the height of the bridges and of the rails, and it says where the water is. `solids.ts` reads the solid parts of each model from its triangles. No physics engine is necessary.
- Every vehicle stops for the player. A car on a country road is late after a stop, and then drives a little faster until it is back on its plan.

## Consequences

- The world ends 4,000 units (10 km) from the city. Farther away, the numbers of a graphics card are not exact enough for the patterns of the ground.
- A new model that people must walk through or over needs an entry in the `SOFT` list of `solids.ts`.
- The mountains are models. The ground itself is flat.
- The bicycle and the drone are not ways to move any more (owner decision, 2026-12-24).
