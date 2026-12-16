# Spec: AI text themes (Milestone 6)

| Field | Value |
| --- | --- |
| Status | Draft: needs owner answers (see Open questions) |
| Date | 2026-12-16 |
| Epic | beads `fc-jb6` (this spec is `fc-jb6.11`) |
| Sources | `docs/PLAN.md` section 10 and Q9; ADR-0001, ADR-0003, ADR-0006; `docs/security/threat-model-share.md`; `docs/security/threat-model-ai.md` |

## Problem statement

Text questions are the richest part of a survey. Form City shows only keyword counts for them today. Keywords miss meaning: "too loud", "noisy", and "cannot hear" are three words for one idea. The owner wants to see the main ideas in 200 free-text answers without reading all of them.

AI can group answers into themes. But it needs the answer text. That text may hold personal data, and it leaves the device. This is a break from local-first (ADR-0001). The owner must choose it with full knowledge, per question.

## Solution

The owner opens a text question and clicks **Find themes with AI**. A consent screen shows what text leaves the device, where it goes, and what Form City removes first. The owner sees the exact redacted text and agrees. Form City sends the answers in batches. The AI returns 3 to 8 themes and assigns each answer to one or more themes. The owner reviews the themes, renames, merges, or splits them, and saves. The saved themes become stalls and sculptures in the plaza archetype.

The saved result never changes when someone opens the city. Publishing shares only theme labels and counts, never answer text, and a theme must have at least 3 answers.

## User stories

1. As an owner, I want to start AI theming per question, so that no other question sends text.
2. As an owner, I want AI theming off until I turn it on, so that nothing leaves my device by surprise.
3. As an owner, I want a consent screen that names the provider and the number of answers, so that I know who gets my data.
4. As an owner, I want to see the exact text that will be sent, so that I can check it.
5. As an owner, I want emails and phone numbers removed before sending, so that I do not leak contact details by accident.
6. As an owner, I want columns that look personal (name, email, phone) never sent, so that the safe choice is the default.
7. As an owner, I want a clear warning that names inside free text are not removed, so that I can exclude a question that has them.
8. As an owner, I want to cancel at any step before the send, so that I stay in control.
9. As an owner, I want a progress bar and a cancel button during a run, so that a long run does not feel stuck.
10. As an owner, I want 3 to 8 themes with a label and a short description, so that I can read them at once.
11. As an owner, I want each answer to belong to one or more themes, so that mixed answers count in each theme.
12. As an owner, I want to open a theme and read its answers on my device, so that I can check that the label is fair.
13. As an owner, I want to rename a theme, so that the label fits my audience.
14. As an owner, I want to merge two themes, so that near duplicates become one.
15. As an owner, I want to split a theme by hand, so that I can fix a theme that mixes two ideas.
16. As an owner, I want my edits to survive a new AI run, so that I do not lose my work.
17. As an owner, I want to move one answer to another theme, so that I can fix a single mistake.
18. As an owner, I want the model, prompt version, and date shown next to the themes, so that I know how they were made.
19. As an owner, I want the saved themes to stay the same when I reopen the city, so that the result is stable.
20. As an owner, I want to run again and compare, so that I can try a better result without losing the old one.
21. As an owner, I want the keyword themes to stay available, so that I have a free local option.
22. As an owner, I want to see the privacy check before I publish AI themes, so that I know what viewers will see.
23. As an owner, I want themes with fewer than 3 answers grouped into "Other", so that small groups stay hidden.
24. As an owner, I want to check every label before publishing, so that a label cannot quote a person.
25. As an owner, I want clear errors (offline, too many requests, provider down), so that I know what to do.
26. As an owner, I want a failed run to keep my existing themes, so that an error never destroys work.
27. As a viewer, I want to see theme labels and counts in the plaza, so that I understand the open answers.
28. As a viewer, I want a note that says the themes were made with AI and edited by the owner, so that I can judge them.
29. As a viewer, I want to see no answer text, so that nobody is exposed.
30. As an operator, I want caps per client, per day, and per service, so that the cost stays bounded.
31. As an operator, I want no answer text in logs, so that a log leak exposes nothing.
32. As an operator, I want the provider key only in a Worker secret, so that the key cannot leak from the web app.
33. As a maintainer, I want a fixed evaluation set and an agreement score, so that I can change a prompt or model with evidence.
34. As a maintainer, I want one provider interface, so that I can switch models with no change in the web app.

## Implementation decisions

### 1. What leaves the device

| Item | Sent? |
| --- | --- |
| Answers of the chosen text question, after redaction | Yes, only after consent |
| The question title | Yes. It gives the AI context. The owner sees it in the preview |
| Other questions, other columns, row order, timestamps | Never |
| Columns that `detectPersonalColumns` flags (name, email, phone) | Never, even if chosen |
| Source file name, project title | Never |
| Answer text, in any published snapshot | Never (unchanged from the share spec) |

Rules:

1. **Opt-in per question.** There is no global switch. Consent is stored per question and per provider. A new run, a new provider, or an edited question asks again.
2. **Consent screen.** It shows, in plain words: the provider and the route (direct or through the Form City Worker); the number of answers and characters; the exact redacted text in a scrollable preview; what is removed (emails and phones, counts); what is not removed (names and any detail inside a sentence); where the result is stored (your device); that the provider may keep requests for a short time (text from the provider terms, see open question Q-A5); and a choice to continue or cancel. The default focus is **Cancel**.
3. **Redaction before send.** A pure function `redactAnswer(text)` in `packages/ai` runs on the device. It replaces:
   - emails with `[email]`,
   - phone numbers (Latin and Arabic-Indic digits, spaces, dashes, a leading `+`) with `[phone]`,
   - web addresses with `[link]`,
   - `@handles` with `[handle]`,
   - any run of 7 or more digits with `[number]`.

   Names are **not** redacted. A reliable name finder does not exist for English and Arabic, and a wrong guess gives false safety. The consent screen says so. The owner can exclude single answers in the preview.
4. **Length cap.** Each answer is cut at 1,000 characters before sending. Empty answers are skipped.
5. **Redaction is idempotent and testable.** The redacted text is what the preview shows and what the request holds. No second copy exists.
6. **Answers get an index, not an identity.** Each answer is sent as `{ i, t }` with `i` a number from 0 to n-1 in a shuffled batch. The real row number never leaves the device. The device keeps the map from `i` to row.

### 2. Provider options (answers Q9)

All options sit behind one interface in `packages/ai`:

```
interface ThemeProvider {
  id: string;                       // for example "worker-claude"
  model: string;                    // for example "claude-haiku-5-5"
  themesForBatch(input: BatchInput, signal: AbortSignal): Promise<BatchResult>;
  mergeThemes(input: MergeInput, signal: AbortSignal): Promise<MergeResult>;
}
```

| Option | Privacy | Cost to the project | Quality | Effort | Verdict |
| --- | --- | --- | --- | --- | --- |
| **A. Claude Haiku 5.5 (`claude-haiku-5-5`) through the Form City Worker** | Text passes through the Worker (transit only) to one provider. Key stays in a Worker secret. | Project pays. Bounded by caps. | High, handles Arabic and English, supports JSON schema output | Medium: Worker endpoint, quotas | **Recommended** |
| B. Same model, bring your own key (browser calls provider) | Text goes only to the provider. Key stays in the browser. | Owner pays | Same as A | Low, but the key sits in the page (XSS risk) | **Optional second mode**, same interface |
| C. Small model on device (WebGPU) | Text never leaves the device | None | Weaker, slow on phones, large download (hundreds of MB), weak Arabic | High | Later. Best fit for the local-first promise. Out of scope for v0.7.0 |
| D. OpenAI small model through the Worker | Same as A | Project pays | Comparable | Same as A, plus a second provider to maintain | Not now. The interface allows it later |

**Recommendation.** Ship option A as the default and keep option B behind the same interface if the owner wants it. Reasons:

- Most owners are students. Few have a provider key, and a key pasted in a web page is a real risk.
- A single Worker route gives one place for caps, schema checks, and the system prompt.
- The PLAN says "hosted comes after accounts". That limit exists to control cost. Per-client and global daily caps (decision 4) control it without accounts.

This **changes PLAN 10.2** (BYO first) and the ticket `fc-jb6.2`. It needs the owner's answer to Q-A1 and a new ADR (`ADR-0007`, hosted AI proxy). The share design says text answers stay off the server. This feature breaks that rule for one case, so the ADR must say so, and the consent screen must say so.

If the owner prefers BYO first, option B ships alone. The rest of this spec stands: the Worker route is then a later ticket.

**Cost estimate for option A.** Assumptions: an answer is about 30 words, or about 50 tokens. A batch holds 200 answers. Each batch adds about 600 tokens of fixed prompt. Output is about 15 tokens per answer (index and theme ids) plus a short theme list. The merge call adds about 1,500 tokens in and 400 out.

| Per 1,000 answers | Tokens |
| --- | --- |
| Input: 1,000 x 50 + 5 batches x 600 + merge 1,500 | about 54,500 |
| Output: 1,000 x 15 + 5 x 300 + merge 400 | about 17,000 |

Price used here: **1 USD per million input tokens and 5 USD per million output tokens**. This is the Haiku 4.5 price, used as a stand-in. **Check the real price of `claude-haiku-5-5` before launch.**

Cost = 54,500 x 1/1,000,000 + 17,000 x 5/1,000,000 = 0.055 + 0.085 = **about 0.14 USD per 1,000 answers**. A tenfold error in either price still keeps one typical run (200 answers) below 0.30 USD. Prompt caching of the fixed prompt can lower the input part. It is not needed at this size.

### 3. Output schema and storage

The model returns, through the provider's JSON schema output:

```
{ themes: [{ id, label, description }],
  assignments: [{ i, themeIds }] }
```

The Worker and the device both validate it (decision 5). Rules: 3 to 8 themes; unique ids; labels up to 60 characters; descriptions up to 200; each `themeIds` list has 1 to 3 known ids; each `i` appears at most once.

**Stays on the device** (in the saved project, IndexedDB): the assignments (row to theme ids), the descriptions, the edit history, and every run.

**Goes into `Aggregates.themes`** (and so into a snapshot, after the privacy rules): this extends `ThemeAggregate`:

```
{ id, label, count, share, source: 'keywords' | 'ai',
  ai?: { provider, model, promptVersion, createdAt, edited: boolean } }
```

- `count` is the number of answers in the theme. `share` is `count / answered`, rounded to 4 places, as for keywords.
- There are **no example ids and no example text** in the published data. A row index in a public snapshot lets a viewer match a theme to a row order. A quote can name a person. The owner reads examples on their device only.
- `ai` holds the model name, prompt version, and date (`fc-jb6.6`). `edited` is true when the owner changed anything. The saved result is read-only data: opening a city never calls a model.
- A run keeps its inputs: the redacted text hash (SHA-256, not the text), the batch size, and the prompt version. This lets a maintainer explain a difference.
- `source` changes from `'keywords'` to `'keywords' | 'ai'`. `parseSnapshot` accepts both and checks the `ai` fields. A snapshot may carry only one theme set per question: AI themes replace keyword themes when the owner chooses them.

Keyword themes are still **not published** today (share spec). This spec changes that only for AI themes that pass the k-rule (decision 8). The owner chooses to include them in the publish dialog. The default is off.

### 4. Worker endpoint contract

`POST /api/themes`, JSON, no account. The route sits next to `/api/cities` in `apps/worker`.

Request:

```
{ step: 'batch' | 'merge',
  promptVersion: string,
  questionTitle: string,          // up to 200 characters
  language?: 'en' | 'ar' | 'auto',
  answers?: [{ i: number, t: string }],   // step 'batch': 1 to 200 items
  themes?: [{ id, label, description }] } // step 'merge': 2 to 40 items
```

Response `200`:

```
{ model, promptVersion,
  themes: [...], assignments: [...] }   // step 'batch'
{ model, promptVersion, themes: [...],
  mapping: [{ from, to }] }             // step 'merge': old theme id -> merged id
```

Rules:

1. **Limits.** At most 200 answers per call. At most 1,000 characters per answer. At most 256 KB per body (checked by header and by stream, like the city routes). The Worker answers `413 too_large` above these.
2. **Batching.** The device splits answers into batches of 200, runs up to 2 calls at once, then sends one `merge` call with the theme lists. After the merge, the device re-assigns each batch's themes through `mapping`. The merge call carries labels and descriptions only, never answers.
3. **Quotas reuse `quota.ts`.** The `usage` table and `clientKey` stay as they are. New keys: `ai:<client>` and `ai:*`. `bump` gets an `amount` argument, because the unit is **answers**, not calls. Starting caps (constants, a guess to tune): 1,500 answers per client per day; 20,000 answers per day for the whole service. A refused client does not touch the global count, as for creates. A per-minute rate-limit binding allows 6 calls per client. A 429 sends `Retry-After`.
4. **Fixed prompt.** The system prompt lives in the Worker and carries `promptVersion`. The client sends only data. The Worker rejects an unknown `promptVersion` with `400 invalid_request`. User text goes in a data block, with a rule that text inside it is data and never an instruction (TM-AI-002).
5. **Validation of output.** The Worker parses the provider reply, checks it against the schema, drops unknown ids and indexes outside the request, and answers `502 provider_error` if it cannot repair the reply. It never forwards raw provider text.
6. **No logging of text.** The Worker logs method, route pattern, status, duration, and counts (answers, tokens). Never a title, a label, an answer, or an error message from the provider. On a 5xx it logs the error name only.
7. **Zero retention on our side.** The Worker keeps nothing: no D1 row, no R2 object, no cache entry, no queue. The request lives in memory until the reply. Cloudflare observability stays off. The `Cache-Control` of the reply is `no-store`.
8. **Provider retention** is outside our control. Use the provider's no-training terms and, if it exists for this account, zero data retention. State the real terms in the consent text. Do not claim more than the terms say.
9. **Errors:** `{ error: { code, message } }` with `invalid_request`, `too_large`, `rate_limited`, `provider_error`, `unavailable`. The client shows fixed messages and never the server text, as in `api.ts`.
10. **CORS** uses the same `ALLOWED_ORIGIN` rule. It fails closed.
11. **Timeout.** The Worker aborts the provider call after 25 s and answers `504`-class `provider_error`. The device retries a batch once.
12. **Secret.** `ANTHROPIC_API_KEY` is a Worker secret. It is never in `apps/web`, never in `wrangler.jsonc`, never in logs.

### 5. Theme editor (`fc-jb6.7`)

- Operations: rename, merge (two or more), split, move one answer, delete a theme (its answers become unassigned), and add an empty theme.
- **Split** is by hand: the owner picks answers to move into a new theme. No new AI call is needed. An optional "Suggest a split" call is out of scope.
- **User edits win.** Each edit is stored as an operation in an ordered list: `{ op, args }`. The saved themes are `apply(edits, aiResult)`. A new AI run replaces `aiResult` only. The device replays the edits on the new result where theme ids still match. An edit that no longer applies is shown as "could not apply" and the owner decides.
- Edits are pure functions in `packages/core` (no DOM), so tests run without a browser.
- The editor works from the keyboard. Every operation has a button and a text label.
- `count` and `share` are always recomputed from assignments. They are never edited by hand.

### 6. Evaluation (`fc-jb6.8`)

- A fixture set of **3 text questions** in `packages/ai/fixtures`: one English (about 120 answers), one Arabic (about 120), one mixed with short answers. A human labels each answer with themes. The labels are written by the owner or by a reviewer who did not see model output.
- **Agreement score.** Match each model theme to the human theme that shares most answers. Then compute, over answers, the average **Jaccard similarity** between the model's set and the human's set of themes. Also report theme count and the share of answers with no theme. A second score, **adjusted Rand index** on the primary theme, gives a check that does not depend on matching.
- **Baseline.** Record the score of the keyword themes. AI must beat it by a margin set after the first run. Do not set a number before the first run.
- A prompt or model change must report the score before and after, in the pull request. The score file is committed.
- The eval runs by hand (`pnpm eval:themes`) with a real key. It does not run in CI, because it costs money and varies. CI runs the scorer against recorded replies.
- Fixture text is synthetic or consented, with no real personal data.

### 7. Failure modes

| Failure | Behavior |
| --- | --- |
| Offline or Worker down | Fixed message. Nothing is saved. Existing themes stay |
| 429 (quota) | Show the limit and the reset time (UTC midnight). Offer keyword themes |
| Provider error or timeout | Retry the batch once. Then stop and keep finished batches in memory. The owner can resume |
| Invalid or schema-breaking reply | Worker repairs or answers 502. The client never saves an unvalidated result |
| Fewer than 3 or more than 8 themes | Worker asks again once. If it still fails, the client merges or accepts and tells the owner |
| Too few answers (under 20) | Block the run. Themes need volume. Suggest keyword themes |
| Too many answers (over 5,000) | Ask the owner to sample 1,000. Do not run silently |
| Cancel during a run | Abort all calls. Save nothing. Existing themes stay |
| Model gives a wrong or biased label | The owner edits it. The label is checked before publish (decision 8) |
| Prompt injection in an answer | Output is schema-checked. No tool, no link, no state change is possible (TM-AI-002) |
| Model or prompt changes later | Saved themes do not change. A new run is a new result with a new `ai` block |

### 8. Publishing AI themes: the `k = 3` rule

AI themes are published only if all of these hold. The same function runs in the browser and in the Worker (`checkPublishable`).

1. A theme with `count` below 3 is merged into a theme named **Other**. If Other is still below 3, it is hidden, with the label "Hidden for privacy".
2. **Complement suppression** applies. The visible counts must not let a viewer subtract a hidden theme below 3, so the rule from the share spec (`applySmallGroupRule`) runs on themes too.
3. The owner must confirm the labels in the publish dialog. The dialog lists every label and description (descriptions are never published, only labels).
4. A label is rejected if it has more than 60 characters, holds an email or phone pattern, or has 4 or more words that all start with a capital letter (a likely name). The owner can edit or confirm.
5. Assignments, row indexes, descriptions, and answer text are never in the snapshot. `parseSnapshot` rejects them.
6. The version-difference rule from the share spec applies. A new theme run with a changed answer count between 1 and 2 is blocked, as for options.
7. The default in the publish dialog is **do not publish AI themes**.

### 9. Web app

- A "Find themes with AI" button on a text question. It is hidden for a question that `detectPersonalColumns` flagged.
- Consent screen, then a progress view, then the editor, then **Save**.
- The plaza archetype draws one stall or sculpture per theme (`fc-jb6.9`). The 3D look is out of scope here.
- Settings holds: the provider choice (Worker or own key, if Q-A1 allows), and a "Forget my key" button for option B.
- All theme text renders as text nodes. No `{@html}`.

## Testing decisions

Test at the highest seam that does not need a real model.

- **`packages/ai` redaction:** unit tests with emails, phones in Latin and Arabic-Indic digits, links, handles, and long digit runs. A property test: after `redactAnswer`, no email or phone pattern remains. A test that names stay (documents the limit).
- **Provider interface:** run the full flow (batch, merge, remap, assign) against a fake provider with recorded replies. Cover failure replies (bad JSON, unknown ids, 2 themes, 12 themes).
- **Theme editor (core):** tests through `apply(edits, result)` for each operation, for replay on a new run, and for "user edits win".
- **Privacy:** tests through `buildSnapshot` and `parseSnapshot`: no assignment, row index, description, or answer text appears in the snapshot JSON. Themes below 3 merge into Other. Complement suppression holds. Mutation test the k-rule once.
- **Worker:** tests through `fetch` with Miniflare and a fake provider binding. Cover a valid batch and merge, each size cap, an unknown prompt version, quota caps per client and global (D1 rows set to the cap), a refused client not counting globally, a bad provider reply (502), and that logs hold no answer text (spy on `console.log`, as the share threat model suggests).
- **Web:** Playwright against `wrangler dev` with the fake provider: consent shows the redacted preview, Cancel sends nothing (assert no request to `/api/themes`), a run fills the editor, edits persist after reload, and a published snapshot holds no answer text.
- **Eval:** the scorer has unit tests against hand-made label sets with known scores.
- Every test must fail when the behavior it covers breaks.

## Acceptance criteria

1. No request to `/api/themes` or to a provider leaves the browser before the owner agrees on the consent screen. Test: network trace after Cancel is empty.
2. The consent screen shows the provider, the number of answers, and the exact redacted text.
3. Emails and phone numbers do not appear in any request body. Test: property test and an end-to-end trace.
4. A flagged personal column cannot be sent.
5. The Worker holds no answer text after a request: no D1 row, no R2 object, no log line.
6. The provider key appears nowhere in `apps/web` output. A CI check greps the build.
7. Themes carry model, prompt version, and date. Reopening a saved city gives identical themes with no network call.
8. Rename, merge, split, and move work from the keyboard. A user edit survives a new run.
9. A published snapshot holds labels and counts only. A theme under 3 answers does not appear alone.
10. The eval set has 3 questions. The agreement score and the keyword baseline are committed with the first prompt.
11. Quotas reuse `quota.ts`. Both caps return 429 with `Retry-After` in tests.
12. `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` pass.
13. Threat model `docs/security/threat-model-ai.md` has no open high item before the first deploy of the endpoint.

## Out of scope

Accounts and paid plans. On-device models (option C). Embeddings or search over answers. Sentiment scores. Translating answers. Publishing answer text or quotes. AI for number, choice, or date questions. Streaming partial results. Production deploy and the provider account (needs the owner).

## Tickets (beads, task graph)

| Ticket | Title | Blocked by |
| --- | --- | --- |
| `fc-jb6.11` | This spec | none |
| `fc-jb6.4` | Redaction: emails, phones, links, handles | spec |
| `fc-jb6.1` | `packages/ai`: provider interface and one provider | spec |
| `fc-jb6.5` | Batched theming, JSON schema output, merge call (includes the Worker route) | `fc-jb6.1`, `fc-jb6.4` |
| `fc-jb6.2` | Own-key mode (option B). Only if the owner chooses it (Q-A1) | `fc-jb6.1` |
| `fc-jb6.3` | Consent dialog | `fc-jb6.4` |
| `fc-jb6.6` | Save themes with model, prompt version, date; k-rule in snapshot | `fc-jb6.5` |
| `fc-jb6.7` | Theme editor | `fc-jb6.6` |
| `fc-jb6.8` | Eval set and agreement score | `fc-jb6.5` |
| `fc-jb6.9` | Plaza stalls and sculptures | `fc-jb6.6` |
| `fc-jb6.10` | Release v0.7.0 | all above |

Add one ticket: **ADR-0007 hosted AI proxy** (blocks `fc-jb6.5`). Add one ticket: **threat controls for the AI route** (`docs/security/threat-model-ai.md`).

## Open questions for the owner

| ID | Question | Default if no answer |
| --- | --- | --- |
| Q-A1 | Which route for v0.7.0: Worker proxy (A), own key (B), or both? This changes PLAN 10.2. | A only. B later if asked |
| Q-A2 | Provider and model: `claude-haiku-5-5`, or another? The price above is a stand-in. | `claude-haiku-5-5` |
| Q-A3 | Who pays, and what is the monthly cap? The starting caps are 20,000 answers a day, about 3 USD a day at the stand-in price. | Cap at 3 USD a day, billing alert on |
| Q-A4 | Is it acceptable that answer text passes through the Worker, against the "text stays off the server" rule in the share spec? It needs `ADR-0007`. | Yes, transit only, with consent |
| Q-A5 | Does the provider account have zero data retention? What exact retention text do we show on the consent screen? | Show the provider's standard terms. Do not claim zero retention |
| Q-A6 | Add Cloudflare Turnstile before the first call, to stop scripts that use the route as a free model? | No for v0.7.0. Add if abuse shows |
| Q-A7 | Who writes the human labels for the eval set, and can they be shared in the public repo? | Owner labels synthetic data |
| Q-A8 | Should AI themes be publishable at all in v0.7.0, or local only? | Publishable, off by default, k = 3 |
| Q-A9 | Which languages must work at launch: English and Arabic, or English only? | English and Arabic |
