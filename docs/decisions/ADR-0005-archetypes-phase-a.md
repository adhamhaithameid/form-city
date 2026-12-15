# ADR-0005: Archetypes, phase A

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-15 |

## Context

`docs/PLAN.md` sections 5.1, 6.2, and 6.3 describe a `BuildingKit` as JSON data in `packages/themes`, passed to `generateCity`. Phase A parts are procedural boxes in code. An Opus 5.5 advisor reviewed the design before we built it.

## Decision

1. **The selector lives in `packages/city`.** `archetypeOf(kind, answered, optionCount, thresholds)` returns an id such as `residential.tower`. Tier limits are config (`CityConfig.tiers`, default from PLAN 6.2). The selector never sees floors.
2. **`CitySpec` stays small.** Each building gets one field, `archetype`, next to its `seed`. `CITY_VERSION` is 2. The renderer builds parts from the archetype, the seed, and the units. No part or transform is stored, so snapshots and `.formcity` files stay small.
3. **No `packages/themes` yet.** Phase A looks are code (`apps/web/src/lib/city/styles.ts`). The plan promise "add an archetype without a code change" starts with glTF models in M4. `generateCity` takes no `kit` argument. This changes PLAN 5.1.
4. **Truth layer.** A style may change width, roof, base, and how the body steps in. Body height is `floors x FLOOR_H` and nothing else. Roofs have a constant height and sit above the body. Tests check this for every archetype and many floor counts.
5. **Fixed lots stay.** A style changes only the tower width inside the lot. Boxes are clamped to the lot for 1 to 40 options. This fixed an old bug: 17 or more options made a grid wider than the lot.
6. **Draft mapping (Q1) ships as is.** Text and date questions have no towers yet, so they are a ground slab.

## Consequences

- Good: one extra field and one version bump. The truth layer is easy to test.
- Cost: a style change needs a code change until M4. Colors and facade variants are not built.
- Cost: a roof adds a small constant height above a tower. Readers must compare the body, not the roof. Check this in the usability tests, and say it in the legend if readers are confused.
- Open: Q1 (the family mapping) and Q10 (the art style) still need the owner.

## Rollback

Revert the PR. `CITY_VERSION` goes back to 1. Saved `.formcity` files hold only the table and the user's choices, so they are not affected.
