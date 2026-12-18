# Security policy

## Report a vulnerability

Do not open a public issue for a security problem.

Report it in private with GitHub private vulnerability reporting:

https://github.com/adhamhaithameid/form-city/security/advisories/new

Include these details:

- The affected path. For example, a page in `apps/web` or a function in `packages/core`.
- Steps to reproduce the problem.
- The effect an attacker could gain.
- Your name or handle for credit. This is optional.

Do not send real dataset contents, `.formcity` files with real data, or API keys. Describe the data shape instead.

## Response target

We aim to reply within 7 days. The reply confirms receipt and starts triage. It does not promise a fix date.

## Scope

In scope:

- `apps/web`: the browser app, including opening `.formcity` files and the Share dialog.
- `packages/core` and `packages/city`: import parsing, aggregation, and privacy rules.

Out of scope:

- `prototype/`. It is frozen reference code and is not deployed.
- Denial of service through high request volume.
- Problems in third-party services. Report those to their owners.

## Data we store

- Form City runs in the browser. It has no server that stores your data. Imported rows stay on your device.
- A `.formcity` file holds every response. The owner of the file decides who gets it.
- The Cloudflare share service is parked on the `production` branch. It is not deployed.

Fixes ship on the `main` branch.
