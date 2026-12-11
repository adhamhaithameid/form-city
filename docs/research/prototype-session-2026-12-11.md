# Prototype session notes — 2026-12-11

Summary of the chat session that built the v0.0.1 prototype. The original chat was in Egyptian Arabic.

## What the prototype does

- It loads a sample café survey with made-up data: 248 responses, 12 questions, 4 districts.
- Each form page is a district. Each question is a building. Each answer is a tower. Tower height shows the share of people who chose that answer.
- The user can orbit, pan, and zoom. A click on a building flies the camera in and opens a panel with the counts for each answer.
- For written answers, the towers show the most frequent words.
- A table view shows the same results as plain tables, for accessibility.
- Data sources: a Google Forms CSV export, an Excel file, cells pasted from Google Sheets or Excel, or a file dropped on the page.

## What was tested

- A headless browser loaded the page and took screenshots.
- Checked: the sample city, entering a building, and paste import. No errors.

## What was not tested

- Upload of a real `.xlsx` file.
- Touch input on a mobile device.

## What was not built

- A live link to a Google Sheet. The page cannot call an external server. A live link needs a backend and Google sign-in (OAuth).

## Next steps proposed in that session

These were proposals. `docs/PLAN.md` replaces them where they differ.

1. The owner tests the page with real form results and reports problems.
2. Move to SvelteKit and Threlte, with Supabase for auth and database. **Changed:** the plan uses Cloudflare Workers, R2, and D1, and no accounts in the first share release. See `docs/PLAN.md` section 2.
3. Live Google Sheets link through OAuth, with automatic refresh. **Plan:** milestone 8.
4. A quick 2D form builder. A new respondent sees their "brick" go into the city. **Plan:** not in v1. Form City reads existing results first.
