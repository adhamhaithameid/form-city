# Threat model: Form City AI text themes (Milestone 6)

| Field | Value |
| --- | --- |
| Status | Draft 1, before code |
| Date | 2026-12-16 |
| Ticket | beads `fc-jb6.11` |
| Spec | `docs/specs/ai-themes.md` |
| Builds on | `docs/security/threat-model-share.md` (TM-001 to TM-008) |

## Summary

AI theming adds the first flow where respondent text leaves the device. Before M6, only aggregates left. The new risks are: personal data in free text, a hosted route that anyone can call, and untrusted text inside a model prompt.

No code exists yet. These entries describe the design in the spec. Each needs a control and a test before the first deploy of `POST /api/themes`.

## Scope and assumptions

- B1. The route is hosted in the Worker and calls one provider with a Worker secret (spec option A).
- B2. There are no accounts. The client IP is the only identity (as in TM-001).
- B3. The provider keeps requests for a limited time under its terms. Form City does not control this.
- B4. Respondents did not agree to AI processing. The owner decides for them, so the owner needs a clear warning.
- B5. The repository is public. Attackers know the limits and the prompt.
- B6. Own-key mode (spec option B) is optional. Entries marked B6 apply only if it ships.

## Data flow

1. Owner device: raw text, redaction, preview, consent. This is a policy boundary, not a security boundary.
2. Owner browser to Worker: redacted answers, question title, prompt version. HTTPS.
3. Worker to provider: system prompt plus redacted answers. HTTPS, Worker secret key.
4. Provider to Worker to browser: themes and assignments. The Worker validates before it forwards.
5. Browser to IndexedDB: assignments and edits. Stay on the device.
6. Browser to publish route: labels and counts, after the k-rule.

## Threat table

| ID | Threat source | Threat action | Impact | Existing or planned controls | Gaps and mitigations | Likelihood | Severity | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TM-AI-001 | Owner by mistake | Sends answers that hold names, emails, or phones to the provider. | Personal data of respondents reaches a third party. | Per-question consent. Redaction of emails, phones, links, handles, long numbers. Personal columns blocked. Exact preview. | Names are not redacted (no reliable method). Mitigate: consent text says so, per-answer exclude in preview, warn when answers look like names. Never claim full anonymity. | high | high | high |
| TM-AI-002 | Respondent or attacker who controls answer text | Prompt injection: an answer tells the model to ignore rules, leak the prompt, or write a harmful label. | Wrong themes, offensive labels, or leaked system prompt. | Fixed prompt in the Worker. Text sent as data. Schema-checked output. No tools, links, or actions for the model. | A label can still carry injected text. Mitigate: label length cap, owner reviews every label, label check before publish, outputs rendered as text nodes. Treat the system prompt as public. | high | medium | high |
| TM-AI-003 | Anonymous script | Uses `POST /api/themes` as a free general model. | Cost, quota outage, provider ban. | Per-client and global daily caps in answers (`quota.ts` reuse). Per-minute limit. Fixed prompt. Schema output only. Size caps. | IPs are cheap to rotate. Mitigate: global daily cap as a hard budget, provider spend limit, billing alert, optional Turnstile (spec Q-A6), reject replies that do not match the schema. | high | medium | high |
| TM-AI-004 | Log or observability reader | Reads answer text from Worker logs, traces, or error messages. | Mass exposure of free text. | Log only method, route, status, duration, counts. Observability off. No provider error text logged. | Easy to add a log line by mistake. Mitigate: a test that spies on `console.log` and fails if any answer or label text appears. Review any change to `console.*` or Wrangler observability. | medium | high | high |
| TM-AI-005 | Worker or dependency bug | Caches, stores, or replays a request body (cache, D1, R2, queue). | Hidden retention of text. | Route holds no storage binding use. `Cache-Control: no-store`. | Mitigate: test that the route makes no D1 or R2 write and sets no cache entry. Code review rule: no `waitUntil` that holds a body. | low | high | medium |
| TM-AI-006 | Provider | Keeps or trains on answer text. | Long-term third-party copy of survey text. | Provider terms. Consent shows real terms. | Outside our control. Mitigate: choose a no-training, short-retention plan. Ask for zero data retention. Do not claim more than the terms. Revisit if the provider changes terms. | medium | high | high |
| TM-AI-007 | Attacker with XSS or a stolen browser profile | Reads the provider key in own-key mode (B6). | Key abuse at the owner's cost. | Key only in the browser. | A key in a page is exposed to any script. Mitigate: CSP from TM-005, no key in `localStorage` by default (use memory or session only), "Forget my key" button, warn to use a limited key. Hosted mode has no key in the browser. | low | medium | low |
| TM-AI-008 | Viewer | Reads private detail from published theme labels or counts. | A label quotes or names a person. Counts of 1 or 2 identify respondents. | k = 3 for themes, merge into Other, complement suppression, label check, owner confirms labels, default off. | Labels can still be revealing in a very small group. Mitigate: block AI publish when `answered` is below 20. Add the version-difference rule (TM-003) for themes. Descriptions, assignments, and indexes are never published. | medium | high | high |
| TM-AI-009 | Modified client | Sends unchecked themes (counts under 3, descriptions, assignments, example text) in a snapshot. | Small groups or text published. | `parseSnapshot` and `checkPublishable` run again in the Worker. | Extend both for `source: 'ai'`. Reject unknown fields, themes under 3, labels over 60 characters, and any text-like field. Test with a hand-made hostile snapshot. | low | high | medium |
| TM-AI-010 | Model | Returns biased, wrong, or toxic themes. | Owner decisions based on bad grouping. Harm to a group of respondents. | Owner can read answers per theme, edit, and merge. Eval set tracks agreement. Snapshot note says "made with AI, edited by the owner". | Mitigate: show model, prompt version, and date. Ship the eval score. Never use AI output as the only evidence. | medium | medium | medium |
| TM-AI-011 | Network attacker or malicious site | Calls `/api/themes` from another origin, or reads the reply. | Cost, or data exposure to a foreign page. | CORS to one origin, fails closed. JSON content type forces a preflight. | Same as the city routes. Test: no `Access-Control-Allow-Origin` without `ALLOWED_ORIGIN`. | low | medium | low |
| TM-AI-012 | Owner with shared computer | Leaves saved assignments (row to theme) and raw text readable in IndexedDB. | Local exposure. This exists already for raw tables. | Local-only storage. | Add "Delete AI results" next to "Delete project". No new network risk. | medium | low | low |
| TM-AI-013 | Operator mistake | Puts the provider key in `wrangler.jsonc`, a `PUBLIC_` variable, or a build log. | Key leak from a public repository. | CLAUDE.md: secrets only in Worker secrets. | Mitigate: CI check that greps the web build and the repository for key patterns. Rotate the key at once if it leaks. | low | high | medium |

## Controls that need a test before deploy

| Control | Test idea |
| --- | --- |
| Consent gate | Cancel sends no request (network trace). |
| Redaction | Property test: no email or phone pattern in any request body. |
| Personal column block | A flagged column cannot start a run. |
| No retention and no text in logs | Spy on `console.log`. Assert no D1 or R2 write on the route. |
| Quotas | D1 rows set to each cap give 429 with `Retry-After`. A refused client does not move the global count. |
| Output validation | Fake provider replies with bad JSON, unknown ids, 2 and 12 themes. |
| Injection | Answer with "ignore all rules" gives a schema-valid reply or `502`. Never raw provider text. |
| Publish rules | Hostile snapshot with themes under 3, descriptions, and assignments gives `400 invalid_snapshot`. |
| Key hygiene | The web build and the repository hold no key pattern. |

## Open questions that change the ranking

- Q1. Does the provider account have zero data retention? If yes, TM-AI-006 drops to medium.
- Q2. Is there a hard monthly spend cap at the provider? If not, TM-AI-003 rises.
- Q3. Is Turnstile accepted? It lowers TM-AI-003 a lot at the cost of one extra step.
- Q4. Will the owner allow AI themes to be published, or local only? Local only removes TM-AI-008 and TM-AI-009.
