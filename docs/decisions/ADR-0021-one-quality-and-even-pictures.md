# ADR-0021: One quality for a visit, and even pictures

| Field | Value |
| --- | --- |
| Status | Accepted (owner request, 2026-12-25). It replaces point 8 of ADR-0010, and the changing quality of ADR-0014. |
| Date | 2026-12-25 |

## Context

The owner saw a city that lags and flashes. Measured on an Apple M1 with a screen of 1440 by 860 points: 36 to 48 pictures each second, and single pictures of up to 130 ms. The causes were:

- One picture had 2 million triangles. Trees that are some pixels tall had 1.3 million of them.
- `BatchedMesh` is one order for three.js, but the browser on a Mac cuts it into one order for each thing. 1,000 trees took 6 ms.
- Each pixel read the noise picture up to 20 times.
- The app changed the number of pixels, the shadows, and the effects while the person moved. That is what the person sees as a flash.

## Decision

- **One quality for a visit.** `quality.ts` measures the city behind the loader and keeps the level. It goes down only after some seconds with fewer than 24 pictures each second, and never up. A screen with normal points always gets all its pixels.
- **Low graphics is a choice** in the loader and in the settings.
- **Equal things are drawn together** (`batch.ts`, instancing). Only what the camera sees goes to the card. Trees and bushes have a `.low` version of some solid lumps for far away.
- **Rare things are joined.** From high above, all still things with fewer than 16 copies become one shape. On the street they are apart, because they change their shape there.
- **The shadow map holds only what stands still.** It moves by whole points of itself, so no edge jumps. People, cars, and birds have a soft shape on the ground (`shade.ts`).
- **Noise is ready made**: one picture of 1024 by 1024 points, and one read for each pattern.
- **All models are built behind the loader** (`buildAll`).
- A city that nobody touches for 5 seconds draws 30 pictures each second, so a laptop stays cool.

## Consequences

- The loader takes about 3 seconds on an Apple M1.
- The number of draw calls is now the true one: 90 to 105, and about 140 when the shadows are drawn too. The limit of 150 (PLAN 7.4) stays.
- A new model that moves needs a size in the `SIZE` list of `stage.ts`, or it has no shadow.
- When another program keeps the graphics card busy at the start, the app chooses a lower level for that visit. A reload measures again.
