# World models: inventory for the app

| Field | Value |
| --- | --- |
| Status | Approved by the owner on 2026-12-23 |
| Date | 2026-12-23 |
| Scope | The real app at `/app`. Not the landing page. |
| Tickets | `bd list --label app-world` |

This file lists every 3D model that the app needs or might need. Beads holds the work.

**State** says where a model exists today. "Landing" means that `apps/web/src/lib/landing` has it and the app does not use it yet. "Boxes" means plain boxes in the app.
**Wave** gives the order: 1 looks real, 2 alive, 3 walk inside, 4 extras.

## Rules for every model

1. Body height is always floors x floor height. A model never changes a number.
2. Decoration has muted colors and no labels, so it never looks like data.
3. The seed picks each variant. The same data gives the same city.
4. Each model has a near version and a far version.
5. Each model works by day and by night.

## 1. Buildings (they carry data)

The question kind picks the family. The floors of each answer pick the model, from left to right in the table (ADR-0008). All models are real 3D geometry.

| Family | Question kind | Models, small to large | State | Wave | Ticket |
| --- | --- | --- | --- | --- | --- |
| Residential | Single choice | House, apartment block, tower, skyscraper | Boxes | 1 | `fc-tgj.3` |
| Commercial | Checkboxes | Kiosk, store, shopping street, mall | Boxes | 1 | `fc-tgj.4` |
| Civic | Scale, rating | Steps, terrace, amphitheater, stadium | Boxes | 2 | `fc-tgj.5` |
| Industrial | Number | Shed, warehouse, factory, port | Boxes | 2 | `fc-tgj.6` |
| Public space | Text | Garden, plaza, market, park | Empty slab | 2 | `fc-tgj.7` |
| Transit | Date | Bus stop, station, terminal, airport | Empty slab | 2 | `fc-tgj.8` |

Special buildings (`fc-tgj.9`): "Other" options, an answer that nobody chose, and a hidden small group.

### Building parts

| Part | State | Wave | Ticket |
| --- | --- | --- | --- |
| Door, entrance, awning, balcony, cornice | None | 1 | `fc-tgj.1` |
| Roof types, crown, water tank, cooling unit, antenna | Landing, partly | 1 | `fc-tgj.1` |
| Solar panels, roof garden, helipad | None | 1 | `fc-tgj.1` |
| Windows, one row for each floor, lit at night | Landing | 1 | `fc-tgj.2` |
| District gate, question sign, rooftop number | None | 1 | `fc-tgj.10` |
| Crane, scaffold, excavator, truck, cones for the timeline | Landing, no scaffold | 2 | `fc-tgj.11` |

## 2. Interiors (they carry data)

| Model | State | Wave | Ticket |
| --- | --- | --- | --- |
| Lobby with the question and an answer directory | None | 3 | `fc-4gs.5` |
| Lift, stairs, door | None | 3 | `fc-4gs.5` |
| Answer room: wall number, small chart, furniture | None | 3 | `fc-4gs.5` |

## 3. People and animals

People carry data: one person stands for `k` responses. Animals are decoration.

| Model | State | Wave | Ticket |
| --- | --- | --- | --- |
| Person, 12 or more looks, one wheelchair user | Landing, basic | 2 | `fc-d7e.1` |
| Motion: walk, stand, sit, talk, enter a door | Landing, walk only | 2 | `fc-d7e.2` |
| Your avatar for the third-person view | None | 4 | `fc-4gs.6` |
| Birds, dog | Landing | 4 | `fc-d7e.4` |
| Cat, pigeons | None | 4 | `fc-d7e.4` |

## 4. Vehicles (decoration)

| Model | State | Wave | Ticket |
| --- | --- | --- | --- |
| Sedan, SUV, bus | Landing | 2 | `fc-5vk.1` |
| Taxi, van, truck, bicycle, scooter | None | 2 | `fc-5vk.1` |
| Train and passenger plane for the transit family | None | 2 | `fc-tgj.8` |
| Ship and containers for the port | None | 2 | `fc-tgj.6` |
| Drone, car dashboard, bike handlebar for explore modes | None | 4 | `fc-4gs.9` |

## 5. Nature and street (decoration)

| Model | State | Wave | Ticket |
| --- | --- | --- | --- |
| Broadleaf tree, pine | Landing | 1 | `fc-5vk.3` |
| Palm, cypress, bush, hedge, flower bed, grass | None | 1 | `fc-5vk.3` |
| Street lamp, traffic light | Landing | 1 | `fc-5vk.4` |
| Bench, bin, bus shelter, road sign, bollard, planter | None | 1 | `fc-5vk.4` |
| Cafe table, umbrella, post box, bike rack, fountain | None | 1 | `fc-5vk.4` |
| Road, sidewalk, crossing | Landing | 1 | `fc-14w.4` |
| Ground with a round far edge | Landing | 1 | `fc-14w.5` |
| River, banks, bridges | Landing | 4 | `fc-5vk.5` |

## 6. Sky (decoration)

| Model | State | Wave | Ticket |
| --- | --- | --- | --- |
| Sun, moon, stars, sky dome | Landing | 1 | `fc-14w.6` |
| Clouds | None | 1 | `fc-14w.6` |
| Plane that tows the survey title | Landing | 4 | `fc-5vk.6` |
| Hot-air balloon | None | 4 | `fc-5vk.6` |
| Rain, snow, autumn trees | None | 4, idea | `fc-5vk.7` |

## Skills and tools for this work

Installed for Claude Code:

- 3D: `threejs-fundamentals`, `-geometry`, `-materials`, `-textures`, `-shaders`, `-lighting`, `-animation`, `-interaction`, `-loaders`, `-asset-pipeline`, `-performance`, `-postprocessing`.
- Feel: `prototype`, `animate`, `choreograph`, `gestures`, `interrupt-ui`, `break-ui`, `review-animations`, `mobile-native`.
- Design: `design`, `design-audit`, `emil-design-eng`, `ui-ux-pro-max`, `ui-typography`, `dataviz`, `pick-ui-library`.
- Proof: `tdd`, `playwright`, `web-perf`, `accessibility-audit`, `code-review`.

On this Mac, but only in the Codex plugin cache: `web-game-foundations`, `three-webgl-game`, `web-3d-asset-pipeline`, `game-ui-frontend`, `game-playtest`, and `threejs-data-visualization`.

Do not use `threejs-react-three-fiber`: the app uses Svelte and Threlte.

3D programs: Cinema 4D 2024 is installed. Blender is not installed.
