# Security policy

## Report a vulnerability

Do not open a public issue for a security problem.

Report it in private with GitHub private vulnerability reporting:

https://github.com/adhamhaithameid/form-city/security/advisories/new

Include these details:

- The affected path. For example, a route in `apps/worker` or a function in `packages/core`.
- Steps to reproduce the problem.
- The effect an attacker could gain.
- Your name or handle for credit. This is optional.

Do not send real dataset contents, share links, edit tokens, or API keys. Describe the data shape instead.

## Response target

We aim to reply within 7 days. The reply confirms receipt and starts triage. It does not promise a fix date.

## Scope

In scope:

- `apps/web`: the browser app, including the share client in `apps/web/src/lib/share`.
- `apps/worker`: the share API under `/api/cities`, the D1 schema, and the Worker configuration.
- `packages/core` and `packages/city`: import parsing, aggregation, and privacy rules.

Out of scope:

- `prototype/`. It is frozen reference code and is not deployed.
- Denial of service through high request volume.
- Problems in third-party services. Report those to their owners.

## Data we store

- Share snapshots hold aggregates, titles, and labels. Raw imported rows stay in the browser.
- The Worker stores a SHA-256 hash of each edit token. It does not store the token itself.
- The sharing service has no user accounts.

Fixes ship on the `main` branch.
