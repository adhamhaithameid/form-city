# ADR-0017: A free app, a Pro plan with a licence key, and no server

| Field | Value |
| --- | --- |
| Status | Withdrawn on 2026-12-23. The owner decided that the app sells nothing now. The code is in release 0.2.1 (`apps/web/src/lib/plans`), and it is out of the app since 0.5.4. |
| Date | 2026-12-23 |

## Decision

- Everything that is free on 2026-12-23 stays free. The report and the new samples are free too.
- Pro adds: the logo and colour of the customer on pictures and reports, no "Form City" mark, pictures in 4K, and videos of 30 seconds.
- Polar sells it and sends a licence key. The browser asks Polar about the key. That needs no secret and no server of ours. The request holds only the key and a name for the browser.
- A key that was good works for 30 days with no internet. The app asks again after 3 days.
- Four public values open the shop at build time: `PUBLIC_POLAR_ORG`, `PUBLIC_POLAR_BENEFIT`, `PUBLIC_POLAR_MONTH`, and `PUBLIC_POLAR_YEAR`. `PUBLIC_DONATE_URL` opens the donation link. With no values, the app shows nothing about money, and the page may not even connect to Polar.

## Consequences

- A person with technical skill can get round the check. A strict check needs accounts and a server.
- The browser test for the shop runs only on a build that has the values (`apps/web/e2e/plans.test.ts`). CI builds with no values, and tests that nothing shows.
- Nobody tested a real purchase yet. That is a step for the owner and the agent together, in the sandbox of Polar.
