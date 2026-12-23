# ADR-0010: Roof variants, the land around the city, weather, and constant movement

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-23 |
| Changes | ADR-0008 decisions 7 and 8. PLAN 7.2 and Q13 |

## Context

Every answer of one question had the same walls and the same roof, so a block looked like copies of one box.
The city stood alone on grass. The overview was a still picture.

The owner asked on 2026-12-23 for several roof designs that follow real buildings, such as a helicopter landing place, and for lifelike models. The owner also decided that cars and people always move (Q13: yes).

## Decision

1. **A model has several roofs and walls.** The seed of the question and the place of the answer give a number (`turn`). Neighbours have consecutive numbers, so they take different variants. The same city always gets the same ones.
2. **A flat roof carries one set of things.** There are 19 sets, each one follows a kind of roof that exists. A set stays inside the roof. It has a constant height (`TOP_H`), and the sign of the answer stays above it.
3. **Variants never carry data.** Floors stay the only value. One row of windows is one floor on every wall look.
4. **The wall colour is a mix.** The colour of the district lies over the colour of a real material: clay, render, limestone, or metal. The bars in the panel keep the pure colour.
5. **The land around the city is a pure plan** (`outskirts.ts`). It reads only the size of the city: a river with three bridges, a country road, a railway with a halt, a tram line, a lake with boats, farm fields, and hills. A test checks that nothing stands on water, on a road, or on rails.
6. **Movement outside the city is a function of the clock.** Trains, trams, boats, and cars on the country road have no state, so they cannot drift or touch.
7. **Weather is a look.** The user picks clear, rain, snow, or autumn in the settings. It never carries data, and nothing chooses it alone.
8. **The overview moves.** It draws at most 30 frames each second and keeps every pixel. If the computer is too slow for 12 frames, the city stays still for one minute. Reduced motion and computers with no graphics card always get a still city.

## Consequences

- Good: a block looks like a street of real buildings.
- Good: a still camera costs half of the frames that a moving camera costs.
- Cost: an open page now uses the graphics card all the time. "Moving city" in the settings turns that off.
- Cost: a roof set adds up to 5.5 units above a body. The number on the sign is the value, not the top of a mast.
- Cost: the end-to-end tests turn the movement off, so that a picture and a frame count are steady.

## Rollback

Revert the change. Saved files are not affected: weather and movement are choices of the device.
