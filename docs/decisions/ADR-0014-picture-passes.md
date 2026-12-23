# ADR-0014: Extra passes after the picture

| Field | Value |
| --- | --- |
| Status | Accepted (owner request, 2026-12-23: shadows, rays, ray tracing, "like a game") |
| Date | 2026-12-23 |

## Context

A browser gives no access to the ray tracing hardware of a graphics card. Our materials write colours that are ready for the screen, and most effect libraries expect other colours. The app also runs on computers with no graphics card.

## Decision

- `apps/web/src/lib/world/post.ts` draws the city into a texture, and then adds: shade in corners (screen-space ambient occlusion), light rays (marched through the shadow map), reflections (marched through the picture), a glow round lamps, and a last touch on the colours. It is our own code, about 400 lines, with no new library.
- The alpha channel tells how much of a mirror a pixel is. Water, wet ground, and glass write it.
- The shadow map follows the place that you look at. A smaller area gives sharper shadows.
- The setting "Graphics" has three values. "Automatic" stops the passes when frames get slow, and never uses them on a phone or on a computer with no graphics card. "Best" always uses them. "Simple" never does. The print look never uses them.

## Consequences

- A reflection can show only what is on the screen. The sky and the far city come from the light of the sky, as before.
- `picture.isXRRenderTarget` is a switch that three.js keeps for headsets. Check it at each update of three.js. The browser test "graphics" fails if the picture turns black.
- The heights, the windows, and the numbers do not change.
