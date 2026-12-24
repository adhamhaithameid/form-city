# The way to 1.0.0

| Field | Value |
| --- | --- |
| For | Adham, the owner |
| Date | 2026-12-24 |
| Status | Waits for your answers. Nothing in section 4 starts before you confirm it. |

Read section 2 first and answer with the numbers. "Yes to all" accepts each recommended answer.

## 1. Decided

| Date | Decision |
| --- | --- |
| 2026-12-24 | A person shares a city as a file, not as a link. The Share window gives the steps, Cancel, and Download. The file opens with the same view. No server holds a survey. |
| 2026-12-24 | There is no Figma file. The colors and sizes in `apps/web/src/app.css` are the design. |
| 2026-12-24 | The public release and the deploy happen only after you review the app and approve it. |
| 2026-12-23 | Nothing about money. No change to the home page before the public release. Interviews come after it. |

## 2. Questions, round 1

Each question has my recommended answer. "Yes" accepts it.

| # | Question | Recommended answer | Why |
| --- | --- | --- | --- |
| Q1 | Do all windows keep their present look? | Yes. No new design. | All windows already use the same colors, corners, and buttons. |
| Q2 | Must a file with every response open at once too? Today it stops at "Review columns" first. | Yes, and "Edit the columns" goes into the menu. | You want one step from file to view. People must still be able to change a column type later. |
| Q3 | Do the weather, the trees, and the look (night city, print) stay out of the file? | Yes. The file keeps the question, the camera, and day or night. | They are settings of a device. A slow phone must not get the settings of a fast computer. |
| Q4 | Does a file with every response leave out names and emails, with a tick to keep them? | Yes. | Today that file holds everything, and only a warning protects the people in it. |
| Q5 | Do we build "Show one group" before 1.0? Example: only the answers of the students. | Yes. | It is the largest thing that the app cannot do. It answers "who said this?". |
| Q6 | Do you accept the deletions in section 3? | Yes. | Less code and fewer old documents. |
| Q7 | Where do the first testers open the app? | On a preview address that no page links to, after your own review. | They need it on their own phones. This is a deploy, so it needs your clear yes. |
| Q8 | Who are the 3 to 5 testers? | People who have a real survey: a club, a teacher, a cafe. | Friends with no survey test only the pictures. |
| Q9 | Which address does 1.0 use? | The present one, `form-city.adhamhaithameid.is-a.dev`. A bought domain can come later. | It costs nothing, and it works today. |
| Q10 | Where do people report a problem? | The public list of issues on GitHub. | No private email address on a public page. |
| Q11 | Do we ship 1.0 with no crash reports and no visitor counts? | Yes. | "Your survey never leaves this device" is easier to believe when nothing is sent. |
| Q12 | Do all 35 languages ship, with a note that a computer made the translations? | Yes, with a link to report a mistake. | No native speaker has read them. The note is honest. |
| Q13 | Does "Group into themes" with AI get the label "Beta"? | Yes. | Nobody has measured its quality yet, because that needs an API key. |

## 3. Everything that I recommend

### Add

| # | What | Weight | When |
| --- | --- | --- | --- |
| A1 | Edit the columns of a city that is already built (Q2) | 3 | Before 1.0 |
| A2 | Leave names and emails out of a shared file (Q4) | 1 | Before 1.0 |
| A3 | On a phone, "Send" opens WhatsApp or email with the file | 1 | Before 1.0 |
| A4 | Show one group (Q5) | 4 | Before 1.0 |
| A5 | Download the table of results as CSV, with protection against formulas | 1 | After 1.0 |
| A6 | A name, logo, and color of a club on pictures and reports | 2 | After 1.0 |
| A7 | A password on a shared file | 2 | After 1.0, if testers ask |
| A8 | Ready Google Forms that make a good city | 1 | After the interviews |

### Improve

| # | What | Weight | When |
| --- | --- | --- | --- |
| E1 | Sound and models, from your notes | 3 | After your test |
| E2 | What the testers find, and one real Google Forms file | 3 | After Q7 and Q8 |
| E3 | The note about translations, and the "Beta" label (Q12, Q13) | part of A2 | Before 1.0 |
| E4 | The speed on a real phone | part of E1 | After your test |

### Delete

| # | What | Why |
| --- | --- | --- |
| D1 | The public link, accounts, gallery, hosted AI, and Google Sheets from the plan | You chose files. Each one needs a server. |
| D2 | The task for Figma tokens | There is no Figma. |
| D3 | The code that counts visitors (PostHog), and the crash sender (Sentry), if Q11 is yes | No key exists, so this code does nothing today. |
| D4 | The epics with no open task in the task list | They hide the real work. |
| D5 | `docs/ROADMAP.md` | It is about the old plan. This file replaces it. |
| D6 | The merged branches on GitHub and on this computer | About 60 names that nobody needs. `production` stays. |

I do not recommend accounts, a game with points, or more ways to move. They add work and do not help a person to read a survey.

## 4. The plan

16 more to 1.0.0 after release 0.8.4. Each step is one pull request and one release.

| Step | Contains | Weight | Needs | Done when |
| --- | --- | --- | --- | --- |
| 1 | A1 | 3 | Q2 | A person changes a column type, and the open city changes. Each city file opens at once. |
| 2 | A2, A3, E3 | 2 | Q3, Q4, Q12, Q13 | A file with every response has no name or email by default. A phone offers its share sheet. |
| 3 | A4 | 4 | Q5 | The floors and the table show only the chosen group, and the legend says so. A small group stays hidden in a shared file. |
| 4 | E1, E4 | 3 | Your notes | Each note has a change or an answer. |
| 5 | E2 | 3 | Q7, Q8 | Each problem of a tester has a change or an answer. |
| 6 | D1 to D6, and a last check | 1 | Q6, Q11 | All checks pass in Chrome, Firefox, Safari, and on a phone. |
| 7 | **1.0.0: home page and public release** | - | Round 2 | You approve it. |

Steps 1 and 2 change the same windows, so they go one after the other. Step 3 can move. **Stop points for your review: after step 3, and after step 6.**

| Risk | What we do |
| --- | --- |
| "Show one group" can show what one person said | It uses the rule for small groups in each shared file and picture |
| Testers find a large problem | Step 5 can become two releases. 1.0.0 waits |
| A file is changed by hand to attack the app | The app checks the size and each value, and shows text only as text. No one can promise that a file is safe in every other program |

## 5. Questions, round 2

These depend on round 1, so I ask them later.

1. After your test: which sounds and models must change, and how?
2. After step 3: is "Show one group" one choice, or two together (students in year 1)?
3. After step 5: is the app ready, or do we need a second group of testers?
4. Before 1.0: what must the home page say and show? It says "under construction" today.
5. Before 1.0: have you read the privacy page and the terms?
6. Before 1.0: on which day, and where do you tell people?
7. After 1.0: which 10 people do you interview?

## 6. What only you can do

- Test the sound, the models, and the speed on your computer and on a real phone.
- Export one real Google Forms survey as CSV, and delete the private columns.
- Read `/privacy` and `/terms`.
- Ask the testers.
