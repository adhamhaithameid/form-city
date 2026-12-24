> Parked on 2026-12-18. The share engine lives on the `production` branch. See docs/history/cloudflare-sharing.md.

# Spec: Share a city (Milestone 5)

| Field | Value |
| --- | --- |
| Status | Ready for agents |
| Date | 2026-12-15 |
| Epic | beads `fc-kdy` |
| Sources | `docs/PLAN.md` sections 3.1, 4.2, 8.2, 11; ADR-0001, ADR-0003 |

## Problem statement

An owner builds a city from survey results on their own device. Today nobody else can see it. They must take screenshots. They want to send one link to their club, class, or team. They must not leak personal answers by accident.

## Solution

The owner clicks **Publish**. Form City checks the data for privacy risks, shows the result in plain words, and publishes only aggregated counts. The owner gets an unlisted link and a secret edit key. A viewer opens the link and sees the same city, read only. The owner can publish a new version or take the city down with the edit key.

## User stories

1. As an owner, I want one Publish button, so that sharing takes one step.
2. As an owner, I want a privacy check before publishing, so that I do not leak personal data by accident.
3. As an owner, I want columns that look like email, phone, or name to be left out by default, so that the safe choice is the default.
4. As an owner, I want to see which columns are left out and why, so that I can trust the check.
5. As an owner, I want answer options chosen by fewer than 3 people to be hidden, so that small groups cannot be identified.
6. As an owner, I want free-text answers to stay off the server, so that written answers never leave my device.
7. As an owner, I want to be told that unlisted is not private, so that I share with the right people.
8. As an owner, I want a copyable link after publishing, so that I can paste it anywhere.
9. As an owner, I want an edit key that stays on my device, so that only I can change or remove the city.
10. As an owner, I want a recovery link that holds the edit key, so that I can keep editing from another device.
11. As an owner, I want to publish a new version to the same link, so that people see updated results.
12. As an owner, I want to take a city down, so that I can withdraw it.
13. As an owner, I want clear errors when publishing fails (too large, too many requests, offline), so that I know what to do.
14. As a viewer, I want the link to open the city with no account, so that I can look at once.
15. As a viewer, I want the same published city as every other viewer, so that the data reads the same for everyone. The owner sees what viewers will see in the publish report.
16. As a viewer, I want the explorer, the table view, and the legend, so that I can read exact numbers.
17. As a viewer, I want a clear page when a link is wrong or removed, so that I am not confused.
18. As a viewer, I want a small "Made with Form City" link, so that I can make my own.
19. As an operator, I want uploads limited in size and rate, so that the service is hard to abuse.
20. As an operator, I want no raw rows, answers, or tokens in logs, so that a log leak exposes nothing.

## Implementation decisions

1. **Snapshot is the only published data.** A snapshot holds: schema version, title, the dataset shape (questions with titles and kinds, sections), aggregates after privacy rules, the city config (seed, scale mode, tiers), and the theme. It holds no raw rows, no timestamps, and no text answers. A viewer regenerates the city from the snapshot with the same pure functions, so the city is the same.
2. **Privacy rules live in `packages/core` as pure functions**, so the browser and the Worker run the same code:
   - `detectPersonalColumns(table)`: header names and cell patterns for email, phone, and personal names. It returns column indexes with a reason.
   - `applySmallGroupRule(aggregates, k = 3)`: options with a count below `k` (and above 0) get their count and share hidden and a flag. Other buckets are unchanged. Totals stay honest: `answered` is kept.
     - **Complement suppression.** When the option counts add up to `answered`, a viewer could subtract the visible counts from the total and read a hidden option. So `applySmallGroupRule` also hides the next smallest options until the hidden total reaches `k`. Since 0.8.1 all hidden options are one entry at the end, "Hidden for privacy", with no reason and no number. A place between the ratings 3 and 5, or the number of hidden options, says too much. When every person gave a rare answer, only the number of answers is published.
     - **Number questions.** `stats.min` and `stats.max` are single people's answers: they are never published. Bin edges are rounded to a step taken from the bin width (1, 2 or 5 times a power of ten), and the first and last edge move outward past the extremes.
     - **Stats and median.** A question with a hidden option publishes no stats at all. The median is published only from 10 answers, because with fewer it is one person's answer. The mean can stay.
     - **Recheck of complement suppression.** For single, scale and number questions, `checkPublishable` refuses a snapshot when an option is hidden and `answered` minus the visible counts is below `k`. If every option is hidden, nothing more can be learned, so it passes.
   - `checkPublishable(snapshot, k = 3)`: checks the rules again on a parsed snapshot. The Worker runs it and answers 400 on a break.
   - `buildSnapshot(project, options)`: applies both rules, drops text and date questions' content (counts only), and returns `{ snapshot, report }`. The report lists what was removed, for the dialog.
   - `parseSnapshot(unknown)`: validates untrusted snapshot JSON (shape, sizes, kinds, string lengths). The Worker and the viewer both use it.
3. **The Worker validates and stores the snapshot itself.** The browser posts the snapshot JSON to the Worker. The Worker runs `parseSnapshot`, enforces 1.5 MB, then writes D1 (ADR-0007). This replaces the signed-URL upload in PLAN 11.1 step 3: the server must validate what it hosts, and one request is simpler. Record this in ADR-0006.
4. **Identifiers.** `shareId` is 128 random bits, base64url (22 characters). `editToken` is 256 random bits, base64url. D1 stores only `SHA-256(editToken)`. Comparison is constant-time.
5. **API** (JSON, under `/api`):
   - `POST /api/cities` with a snapshot. Returns `201 { shareId, editToken, version: 1 }`.
   - `GET /api/cities/:shareId`. Returns the latest snapshot. `404` when missing or removed. Not cached: `Cache-Control: no-cache` with an ETag, so a take-down shows at once.
   - `PUT /api/cities/:shareId` with `Authorization: Bearer <editToken>` and a snapshot. Returns `{ version }`. The `If-Match: <version>` header (a number, quoted or not) names the version the client last saw. When the city is at another version, the answer is `409 conflict` and nothing is written. Without the header, the update overwrites the current version. A value that is not a number gives `400`. The web app sends the version it published.
   - `201` on create and `200` on update carry `Cache-Control: no-store`, because they hold the edit token or the version.
   - `GET` reads `If-None-Match` as a comma list and ignores a weak `W/` prefix.
   - `DELETE /api/cities/:shareId` with the bearer token. Marks it removed. Returns `204`.
   - Errors: `{ error: { code, message } }` with codes `invalid_snapshot`, `too_large`, `not_found`, `unauthorized`, `conflict` (409), `rate_limited`, `storage_full`.
6. **Storage.** D1 tables `cities` and `city_versions` as in PLAN 11.2, plus `removed_at`, `usage` for the daily counters, and `counters` for the stored-bytes total. The snapshot JSON is the `body` column of `city_versions`. There is no R2 (ADR-0007). Each write is one D1 batch, so there are no orphan objects.
7. **Rate limits.** Two layers, per client (IPv4 address or IPv6 `/64`). Per minute: 10 creates and 60 updates, with the Workers rate-limiting binding (it allows 10 or 60 second periods only). Per day: 50 creates per client, 20 for requests with no `CF-Connecting-IP`, 5000 creates in total, counted in D1. A city keeps its newest 2 versions. In tests, a fake binding that counts, and D1 rows set to the cap. See ADR-0006.
8. **Logging.** The Worker logs only method, route pattern, status, and duration. On a 500 it adds the error name, never the message. Never the body, the token, or the share id in full.
9. **Web app.**
   - A Publish dialog: privacy report, visibility note, publish button, then the link, a copy button, and the recovery link.
   - The edit key is saved in IndexedDB next to the project.
   - The shared view is the route `/c/[shareId]`. It fetches the snapshot, validates it with `parseSnapshot`, and renders the explorer read only (no import, no save, no publish).
   - The Worker URL comes from `PUBLIC_API_URL`. In development the Vite dev server proxies `/api` to `wrangler dev`.
10. **Version-diff rule.** Two versions of one city can be subtracted to read the last few respondents (threat model TM-003). The web app stores the response count of the published version. It blocks an update when the new responses are more than 0 and fewer than 3: the owner waits for at least 3 new responses. The Worker also keeps only the newest 2 versions. The Worker enforces the same rule: it stores `response_count` per city (migration 0004) and answers `400 invalid_snapshot` when an update changes the count by 1 or 2. A city made before the migration has its count filled from its stored body.
11. **Out of scope for this spec:** OG images, QR codes, embed code, accounts, public gallery, production deploy and domain (needs the owner, `fc-kdy.14`).

## Testing decisions

Test at the highest seam:

- **Core privacy and snapshot:** unit tests through `buildSnapshot` and `parseSnapshot` with the fixtures (cafe, Arabic) plus hand-made tables with emails, phones, names, and tiny counts. A property test: no raw cell value of a text question appears anywhere in the snapshot JSON.
- **Worker:** tests through `fetch` against the Worker with real D1 in Miniflare (`@cloudflare/vitest-pool-workers`). Cover create, get, update with the right and the wrong token, delete, 404, size limit, invalid snapshot, rate limit, and that D1 holds only the token hash.
- **Web:** Playwright end to end against `wrangler dev`: build a city, publish, open the link in a fresh browser context, and see the same building count and the same counts in the table view. Check a removed link shows the not-found page.
- Every test must fail when the behaviour it covers breaks. Run a mutation on the privacy rules once.

## Tickets (beads, task graph)

| Ticket | Title | Blocked by |
| --- | --- | --- |
| `fc-kdy.6` + `fc-jev.11` | Privacy rules: personal columns and small groups | none |
| `fc-kdy.5` | Snapshot builder and validator | privacy rules |
| `fc-kdy.1` | Worker scaffold | none |
| `fc-kdy.2`, `fc-kdy.3` | D1 schema, ids, token hashing | worker scaffold |
| `fc-kdy.4` | Create, get, update, delete API (direct upload, ADR-0006) | snapshot validator, D1 |
| `fc-kdy.11` | Rate limits | API |
| `fc-kdy.7` | Publish dialog | snapshot builder, API |
| `fc-kdy.8` | Shared view `/c/[shareId]` | snapshot validator, API |
| `fc-kdy.9` | Update, delete, recovery link | publish dialog |
| `fc-kdy.13` | Threat model and control tests | all above |
