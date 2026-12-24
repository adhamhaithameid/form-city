# The way to 1.0.0

| Field | Value |
| --- | --- |
| For | Adham, the owner |
| Date | 2026-12-24 |
| Status | Round 1 is answered. Round 2 (section 3) waits for your answers. |

## 1. Decided

| Date | Decision |
| --- | --- |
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

13 more to 1.0.0 after release 0.8.7. Each step is one pull request and one release. The tasks are in beads (`bd ready`).

| Step | Contains | Weight | Needs | Done when |
| --- | --- | --- | --- | --- |
| 1 | City files open at once, Share on a phone, Report a problem, the note, and "Beta" | 3 | - | **Done in 0.8.7** |
| 2 | Crash reports and visitor counts | 2 | R3, R4 | A test crash arrives with no text of a survey. The privacy page says what is sent. |
| 3 | Show one group, with two levels | 5 | R7 | The floors and the table show only the chosen group, and the legend says so. |
| 4 | Sound, models, and speed, from your notes | 3 | Your test | Each note has a change or an answer. |
| 5 | The import step, a check of the look, and a last check of everything | 3 | R1, R2 | All checks pass in Chrome, Firefox, Safari, and on a phone. |
| 6 | **1.0.0: home page, search engines, and the public release** | - | R5 | You approve it. |

**Stop points for your review: after step 3, and after step 5.**

| Risk | What we do |
| --- | --- |
| A small group shows what one person said | Shared pictures and result files hide groups of fewer than 3 people |
| A crash report carries survey text | It has no message, only the type of the error and the place in the code |
| A changed file attacks the app | The app checks the size and each value, and shows text only as text. No one can promise that a file is safe in every other program |

## 3. Questions, round 2

"Yes" accepts the recommended answer.

| # | Question | Recommended answer |
| --- | --- | --- |
| R1 | Does your own CSV or Excel file open at once too, with no "Review columns"? | Yes. If the app guesses a type wrong, you correct it on that question. This changes the drawing, not the data. |
| R2 | Do "Sort by hand" and the AI themes stay? They put answers in groups. | Yes. The answers do not change. |
| R3 | Do crash reports go to a free Sentry account in the EU region, in your name? | Yes. The code for it exists. |
| R4 | Does Cloudflare count only page visits, with PostHog off? | Yes. No cookies, and one service less. |
| R5 | Do the testers get the app online as a "Beta", before we call it 1.0.0? | Yes. You approve that deploy first. Problems that they find are fixed before 1.0.0. |
| R6 | Do we close the five empty epics and the three old release tasks? | Yes. Their work is finished, and the history stays. |
| R7 | Is a group one answer of one question, and the second level an answer of another question? Example: faculty is Science, and then year is 1. | Yes. |
| R8 | Is it enough that a report needs a GitHub account? | Yes, for now. Without it we need a server. |
| R9 | Does the Share window still start on "Only the results"? | Yes. "Every response" is one click away and holds the exact data. |
| R10 | Do I merge each release when all checks pass, and ask you only when I have a question? | Yes. The deploy always waits for you. |

## 4. After 1.0

- A builder for surveys, and our own ready forms.
- A club's name and color on pictures, only if the survey file has them.
- Interviews with people who made a survey, friends, and designers.
- Later, if you decide it again: a public link, accounts, a gallery, hosted AI, and Google Sheets. The research is in `docs/OWNER-GUIDE.md`, section 4.

Not planned: a CSV download of the results. You asked what its use is. It is for a spreadsheet, and a city file does not need it.

## 5. What only you can do

- Test the sound, the models, and the speed on your computer and on a real phone.
- Export one real Google Forms survey as CSV, and delete the private columns.
- Read `/privacy` and `/terms`.
- Ask the testers: friends, and people who have a survey.
