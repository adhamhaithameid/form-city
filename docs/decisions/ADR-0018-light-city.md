# ADR-0018: A light city for phones and weak computers

| Field | Value |
| --- | --- |
| Status | Accepted (step 1 of the plan in `docs/OWNER-GUIDE.md`) |
| Date | 2026-12-24 |

## Context

The land around the city made one picture 1.1 million triangles, and 2.4 million with shadows. A computer with no graphics card needed seconds for the first picture. The browser tests on CI use such computers, and most runs of `main` failed there.

## Decision

- `plain.ts` makes a simple copy of each model: points that are near each other become one point. Points on two sides of a thin thing stay apart, so boards and pipes do not go away. No new library, and no second model to draw by hand.
- Phones and computers with no graphics card show the plain copy when a thing is far away. Trees, cars, and lamps keep the simple versions that we made by hand. Other computers show the same city as before.
- Three.js makes the light of the sky with 256 samples for each point, and its smallest size is 256. With no graphics card we use one colour from above and one from below.
- `isWeak()` finds a computer with no graphics card by its name. Safari hides the name, so there the app measures one small picture.

## Consequences

- One picture has 0.45 million triangles, and 0.93 million with shadows. On a Mac with software drawing, a picture with shadows took 198 ms in place of 345 ms.
- With no graphics card, glass and metal have no reflections.
- The first picture still takes some seconds there, because the browser must build the shaders.
- A new model gets its plain copy with no work. The tests in `plain.test.ts` check its size.
