# Design audit of the app screens

| Field | Value |
| --- | --- |
| Date | 2026-12-23 |
| Who | An agent. It looked at pictures of the screens. No person who is new to the app took part. |
| Sizes | 390 x 844, 820 x 1180, and 1440 x 900, in day and night |
| Screens | City, import, share, my cities, settings, search, table, open question, themes, replay, and walk |

## Findings, most important first

| # | Finding | Where | State |
| --- | --- | --- | --- |
| 1 | A long detail panel was taller than the screen, and the page moved up when you opened something in it | Open question, wide screens | Fixed |
| 2 | All towers of one question had the same walls and the same roof, so they were hard to tell apart | City | Fixed: variants (ADR-0010) |
| 3 | "Share" gave every response as the only choice | Share | Fixed: results only comes first |
| 4 | Three ways to open and save a file | Menu | Fixed: Import and Share only |
| 5 | The four looks broke into two uneven lines | Settings, phone | Fixed: an even grid |
| 6 | "Drag to turn the city" showed on the flat map, which does not turn | Flat map | Fixed |
| 7 | The link under the common words was centred, and all other text starts at the left | Open question | Fixed |
| 8 | A browser with no 3D showed only a message and a table | No WebGL | Fixed: the flat map shows |
| 9 | The search shows actions before questions when it is empty | Search | Kept: with one letter, questions come first |
| 10 | The night overview is dark between the roads | City, night | Kept: windows carry the value and must stand out. Check it with people |
| 11 | Signs of eight answers come close to each other on a phone | Open question, phone | Open: ticket |

## What is good

- One accent colour, one font, and one corner radius for each level.
- On a phone, the panel leaves the building in view, and the finger can drag it.
- Day and night have the same layout and the same contrast of text. The automatic accessibility test finds no serious problem.

## Not covered

- A real phone, a screen reader in the hands of its user, and a projector.
- A test with five people. The guide is `docs/research/interview-guide.md`.
