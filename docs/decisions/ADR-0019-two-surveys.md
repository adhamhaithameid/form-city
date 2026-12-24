# ADR-0019: Compare two surveys

| Field | Value |
| --- | --- |
| Status | Accepted (step 4 of the plan in `docs/OWNER-GUIDE.md`) |
| Date | 2026-12-24 |

## Decision

- The city shows one survey. An older survey is a second reading: a thin line round each answer at the height that it had. The floors never change for a comparison, so the scale of PLAN 5.4 stays the only scale. The legend names the lines.
- Lines use the same rule as the floors (`floorsOfShare`). An answer with the same floors has no line. When the city shows counts there are no lines, because two surveys of different size have no common height.
- Questions match when the title and the kind are the same. Answers match by their text. The rows of a grid match together with the title of the grid. We do not guess: a question with a new title is in the list "Only in this survey".
- A change is "clearly higher" or "clearly lower" only when a test of two shares passes at 95%, with at least 5 people expected on each side. Everything else is "about the same".
- Numbers compare the mean. Their groups follow the data, so the groups of two surveys are not the same. Dates and texts are not compared.
- An answer that can be in the group "Other", or that is hidden in a shared city, has no older share. The app does not show a 0 that it does not know.
- Nothing is saved. The comparison ends when you open another city or reload the page. Both surveys stay on the device.

## Consequences

- With many answers, about one of 20 equal answers can look like a clear change by chance. The dialog says that small differences can be chance, and the 95% rule removes most of them.
- The test thinks that the people of the two surveys are different. When the same people answer two times, it is a little too careful.
