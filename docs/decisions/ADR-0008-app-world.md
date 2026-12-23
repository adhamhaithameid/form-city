# ADR-0008: World scale, models by height, and the block layout

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-23 |
| Changes | ADR-0005 decisions 1, 2, 4, and 5. PLAN 5.3, 6.1, 6.2, and 6.3 |

## Context

The app drew plain boxes. The home page already had streets, windows, trees, lamps, and a sky, but at another scale.
ADR-0005 picked the model of a building from the question size. In a survey of 20 people, an answer with 60 percent became a "house" with 15 floors.
Lots stood 0.6 units apart, so there was no room for a road or a person. Districts stood in one long strip, so the first view was mostly empty.

The owner approved the direction on 2026-12-23.

## Decision

1. **The question kind picks the family. The floors of each answer pick its model.** `modelOf(kind, floors)` in `packages/city`: 1 to 3 floors is a house, 4 to 8 an apartment block, 9 to 16 a tower, and more is a skyscraper. The other families follow the same steps.
2. **The question size picks only the site.** `archetypeOf` and its tiers stay in `CitySpec` for that. The sites look the same today.
3. **One world scale.** The app uses the units of the home page: 1 unit is about 2.5 m, one floor is 1.22 units. Every model fits both pages.
4. **One lot is one block.** A block is 32 units wide and has a road on each side. `CitySpec` does not store roads: they follow from the lots.
5. **Compact layout.** A district is 2 lots wide. Three districts stand in a row, with one lot of park between them. `DistrictSpec` has a `z`. `CITY_VERSION` is 3.
6. **A library of its own.** `apps/web/src/lib/world` holds every model, material, and shader of the app. It does not import from the home page, and the home page does not import from it. The owner asked for no change on the home page, so some shapes exist in both.
7. **Realistic materials.** Surfaces are physically based, and the sky lights them. Shaders draw brick, stone, wood, bark, and cloth. No image files.
8. **No filler buildings.** Empty lots are parks. Trees, lamps, and benches never read an answer.
9. **Text and dates have buildings.** A text question shows its most common words. A date question shows at most 12 periods. Both use the same scale as every other answer.
10. **Windows carry data.** One row of windows is one floor. At night, the lit share of the windows is about the share of the answer.

## Consequences

- Good: the app and the home page can change without an effect on each other.
- Cost: two copies of some shapes, such as the moon.
- Good: appending a question or a section still moves no building. A test covers it.
- Cost: inserting a question in an early section can move the districts behind it.
- Cost: during a replay, an answer changes its model as it grows.
- Cost: a roof adds up to 2.6 units above a body. The height of each roof model is constant (`ROOF_H`).
- Cost: realistic surfaces need a graphics card. When frames are slow, `quality.ts` draws shadows less often and then fewer pixels.

## Rollback

Revert the change. Saved `.formcity` files hold only the table and the choices of the user, so they are not affected.
