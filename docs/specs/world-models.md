# World models: the 3D library of the app

| Field | Value |
| --- | --- |
| Status | Built. Approved by the owner on 2026-12-23. |
| Scope | The real app at `/app`. Not the home page. |
| Code | `apps/web/src/lib/world` |
| See them | Open `/studio` in the app. It shows one asset at a time: each finished building, person, model, and material. Keys: arrows step, `n` night, `p` person, `w` wireframe, `t` turn, `f` only the picture, `0` reset. |

## Rules for every model

1. Body height is always floors x floor height. A model never changes a number.
2. Decoration has no labels, so it never looks like data.
3. The seed picks each variant. The same data gives the same city.
4. Sizes are real: 1 unit is 2.5 m.
5. Every model is geometry. There are no image files and no flat pictures.
6. All models share one material, so hundreds of them are one draw call.

## Buildings (they carry data)

The question kind picks the family. The floors of each answer pick the model, from left to right.

| Family | Question kind | Models, small to large |
| --- | --- | --- |
| Residential | Single choice | House with a tiled roof, apartment block with balconies, tower with a roof garden, skyscraper with a crown |
| Commercial | Checkboxes | Kiosk, store, shopping street, mall with a dome. All have awnings and shop fronts. |
| Civic | Rating | Hall with columns and a pediment, larger halls, domes, flags, a statue |
| Industrial | Number | Shed with a sawtooth roof, then round steel tanks with ladders |
| Public space | Text | One round tower for each common word, with market stalls, a fountain, and trees |
| Transit | Date | One glass station for each period, with platforms, a clock, a bus, and a plane |

Special cases: a merged "Other" answer is grey. An answer that nobody chose is an empty lot with a sign.

## Everything else

| Group | Models |
| --- | --- |
| Nature | Broadleaf, round tree, oak, birch, pine, cypress, palm, bush, hedge, flower bed, wild flowers, grass, rock, reeds. Trees have a light version for distance. |
| Street | Lamp, park lamp, traffic light, bench, bin, bus shelter, stop sign, way sign, bollard, planter, cafe table with chairs and a parasol, post box, bike rack, hydrant, newsstand, market stall, fountain, statue, fence, flag, district gate, question board |
| Vehicles | Sedan, taxi, SUV, van, ambulance, bus, truck, tram, train, bicycle, scooter, both with riders, plane, ship, drone, balloon, small plane with a banner |
| Building parts | Eight roofs, parapet, chimney, water tank, cooling unit, solar panels, dish, helipad, balcony, awning, canopy, porch, columns, pediment, steps, ladder, dock, smokestack, containers, harbor crane, floodlight, stage, platform, rails, clock, scaffold |
| Machines | Tower crane, excavator, dump truck, cone, soil |
| Inside | Counter, sofa, plant, lift, door, rope, lamp, pedestal, rug, desk |
| People | One figure with many looks: skin, hair, headscarf, cap, beard, glasses, tie, bag, skirt, wheelchair, child. Knees and elbows bend. One person stands for a fixed number of answers. |
| Animals | Dog, cat, pigeon, gull |
| Sky | Sun, moon, stars, clouds |

## Not placed in the city yet

Tram, train, ship, rails, stop sign, helipad, and desk are in the library only.
Weather and seasons are not built (`fc-5vk.7`).
