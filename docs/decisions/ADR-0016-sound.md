# ADR-0016: The sound of the city

| Field | Value |
| --- | --- |
| Status | Accepted (owner request, 2026-12-23: construction, birds, people, and a sound that depends on the place and the movement) |
| Date | 2026-12-23 |

## Decision

- `apps/web/src/lib/sound/synth.ts` makes every sound from numbers: 22 loops and 8 short sounds. There are no sound files, so there is no licence question and nothing to download.
- `scape.ts` decides what you hear: the loudest sources near the camera (at most 14, and at most 5 of one kind), the sounds all round (wind, a far hum, rain, crickets, the air of a room), and the short sounds (birds, steps, dogs). It is pure, so tests can stand anywhere and listen.
- `player.ts` plays it with the Web Audio API. Each voice has a place in space (HRTF), a distance rule, and the Doppler effect. Walls make the street dull when you are in a room.
- The camera is the ear in every mode. High up there is wind and one soft hum. On the street there are engines, steps, voices, and water.
- Sound is off until the reader turns it on, with a button in the toolbar. A page that makes noise by itself is a problem for people in a class or an office, and for people who use a screen reader. A volume slider is in the settings.

## Consequences

- The sounds are made, not recorded. They are simple, and a person must judge them by ear.
- A new thing that makes noise adds one source in `stage.ts`, and its kind in `REACH`.
