# The way to 1.0.0

| Field | Value |
| --- | --- |
| For | Adham, the owner |
| Date | 2026-12-24 |
| Status | Rounds 1 and 2 are answered. No question is open. |

## 1. Decided

| Date | Decision |
| --- | --- |
| 2026-12-24 | Your own CSV or Excel file opens at once too. If the app guesses a type wrong, you correct it on that question. |
| 2026-12-24 | **No AI in the app.** Answers that the app is not sure about come first, and a person sorts them. This replaces the "Beta" label of the AI themes. |
| 2026-12-24 | Crash reports go to a free Sentry account in the EU, in your name. Cloudflare counts only page visits, and PostHog stays off. |
| 2026-12-24 | The testers get the app online as a "Beta" before 1.0.0. You approve that deploy first. |
| 2026-12-24 | A group is one answer of one question. The second level is an answer of another question. |
| 2026-12-24 | People write a report in the app. A worker makes the GitHub issue in your name, so they need no GitHub account. |
| 2026-12-24 | The Share window starts on "Only the results". |
| 2026-12-24 | The agent merges each release when all checks pass, and asks only when it has a question. A deploy always waits for you. |
| 2026-12-24 | The ways to move are City, Walk, Bird, and Car, and they are always on the bottom bar. The drone and the bike are gone. |
| 2026-12-24 | The world has no end in each view (ADR-0020). Every model is solid, and no vehicle can hit you. |
| 2026-12-24 | **Form City is a viewer.** Nobody edits the data of a survey in the app. |
| 2026-12-24 | A city file opens at once, with no "Review columns" step. |
| 2026-12-24 | A file with every response holds the exact data. The app changes nothing in it and leaves nothing out. A warning says so. |
| 2026-12-24 | The weather, the trees, and the look stay out of a city file. They belong to the device. |
| 2026-12-24 | On a phone, Share opens the normal share sheet. |
| 2026-12-24 | "Show one group" comes before 1.0, with two levels: a group, and a group inside it. |
| 2026-12-24 | People report a problem from Settings, and it goes to the issues on GitHub. |
| 2026-12-24 | Crash reports with no personal data, and visitor counts by Cloudflare, are in 1.0. |
| 2026-12-24 | All 35 languages ship, with a note that a computer made the translations. AI themes have the label "Beta". Both stay after the release, until you are sure of the quality. |
| 2026-12-24 | The address is `form-city.adhamhaithameid.is-a.dev`. |
| 2026-12-24 | The agent can improve the look of the windows. The colors in `apps/web/src/app.css` are the design. There is no Figma file. |
| 2026-12-24 | The main button of the home page says "Try a demo now!". It comes with the public release. |
| 2026-12-24 | A person shares a city as a file, not as a link. No server holds a survey. |
| 2026-12-24 | The public release and the deploy happen only after you review the app and approve it. |
| 2026-12-23 | Nothing about money. No change to the home page before the public release. Interviews come after it. |

## 2. The plan

5 more to 1.0.0 after release 0.9.5. Each step is one pull request and one release. The tasks are in beads (`bd ready`).

| Step | Contains | Weight | Needs | Done when |
| --- | --- | --- | --- | --- |
| 1 | City files open at once, Share on a phone, Report a problem | 3 | - | **Done in 0.8.7** |
| 2 | Your notes: a sharp picture, a loader, sound, controls, collisions, roads, trees, water, and an endless world | 5 | - | **Done in 0.9.2** |
| 3 | The table, the report, and the flat map | 1 | - | **Done in 0.9.4** |
| 3a | Your second notes: speed, no flashing, the car that comes to you, a real gull, roads, parks, and the inside of a building | 1 | - | **Done in 0.9.5** |
| 3b | No AI. Your own file opens at once, and unclear answers come first | 1 | - | No text of a survey can leave the device. A clear file opens in one step. |
| 4 | Show one group, with two levels | 1 | - | The floors and the table show only the chosen group, and the legend says so. |
| 5 | Reports from the app to GitHub, crash reports, and visitor counts | 1 | Accounts and a deploy | A test report makes an issue. A test crash arrives with no text of a survey. |
| 6 | A last check of everything, and the online Beta for the testers | 1 | You approve the deploy | All checks pass in Chrome, Firefox, Safari, and on a phone. |
| 7 | **1.0.0: home page, search engines, and the public release** | - | You approve it | You are sure that it is ready. |

**Stop points for your review: now, after step 4, and before step 6.**

| Risk | What we do |
| --- | --- |
| A small group shows what one person said | Shared pictures and result files hide groups of fewer than 3 people |
| A crash report carries survey text | It has no message, only the type of the error and the place in the code |
| A changed file attacks the app | The app checks the size and each value, and shows text only as text. No one can promise that a file is safe in every other program |

## 3. After 1.0

- A builder for surveys, and our own ready forms.
- A club's name and color on pictures, only if the survey file has them.
- Interviews with people who made a survey, friends, and designers.
- Later, if you decide it again: a public link, accounts, a gallery, hosted AI, and Google Sheets. The research is in `docs/OWNER-GUIDE.md`, section 4.

Not planned: a CSV download of the results. You asked what its use is. It is for a spreadsheet, and a city file does not need it.

## 4. What only you can do

- Test the sound, the models, and the speed on your computer and on a real phone.
- Export one real Google Forms survey as CSV, and delete the private columns.
- Read `/privacy` and `/terms`.
- Ask the testers: friends, and people who have a survey.
