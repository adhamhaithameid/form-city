# ADR-0011: Text themes with Claude, the key of the owner, and a results-only file

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-23 |
| Changes | PLAN 10 (Q9 takes its default: one provider, own key first). ADR-0001 consequences |

## Context

A written question shows its most common words. "near" and "space" say little about what people want.
PLAN 10 describes themes from an AI. This is the only feature that sends answers off the device, so it needs strict rules.
A shared `.formcity` file held every response. The privacy code in `packages/core/src/snapshot.ts` had no caller.

## Decision

1. **One provider: Claude, called from the browser** with the official SDK and the key of the owner. Form City has no server in the path. The model is `claude-opus-5-5` at low effort.
2. **Nothing leaves before consent.** The dialog shows the exact text, the host, what stays, and a price. The owner gives a key and ticks a box for each run.
3. **Only one question goes.** Emails, phone numbers, links, and @names are taken out first. Equal answers go once. Personal names inside an answer are not found, so the dialog shows the text.
4. **The key** stays in the tab. It goes into the storage of the browser only when the owner ticks "Keep the key". It never goes into a project, a file, or a log.
5. **The result is saved** with the model, the prompt version, and the date. Opening a city never calls the AI. A replay counts the saved themes.
6. **The owner wins.** Rename, merge, and split change the saved set. A new run gets the same names again.
7. **An answer is data.** It cannot close its block in the prompt, and every reply is checked against strict rules. A wrong reply is asked for again, at most three times.
8. **One door.** Only `packages/ai/src/anthropic.ts` may use the SDK, and only the consent dialog may load it. `pnpm check:arch` checks both.
9. **The content security policy** lets the page connect to `https://api.anthropic.com`.
10. **Share gives results only by default.** The file has counts and shares through `buildSnapshot`: no rows, no written answers, no dates, no personal columns, and no answer that fewer than 3 people gave. It is version 2 of the file. A file with every response stays version 1.

## Consequences

- Good: no server, no account at Form City, and no stored survey text outside the device.
- Cost: a script that runs in the page could read a kept key. The policy has no inline scripts and one extra host, and the box is off by default.
- Cost: the SDK adds about 100 kB (gzip). It loads only after consent.
- Cost: the owner pays the provider. 100 short answers cost about 0.07 US dollars by our high guess.
- Limit: no real key was used in the tests. The replies in the tests are simulated. Run `pnpm --filter @form-city/ai eval` with a key to get the agreement score.
- Limit: an agent wrote the groups of the evaluation set. A person must check them.

## Rollback

Revert the change. An older app ignores the themes in a saved file and shows the common words. It refuses a results-only file with a clear message.
