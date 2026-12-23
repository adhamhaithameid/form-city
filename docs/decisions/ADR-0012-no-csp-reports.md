# ADR-0012: No reports of content security policy violations

| Field | Value |
| --- | --- |
| Status | Accepted |
| Date | 2026-12-23 |

## Context

The policy blocks violations, and nothing reports them (threat TM-001). A report needs an endpoint. The site is static, and the share Worker is parked.

## Decision

Reporting stays off. We do not send reports to a third party: a report holds addresses and code samples of a page with survey data.
The checks in place are the header assertions in CI, the lint rule against `{@html}`, and a manual look at the browser console at each release.

## Consequences

- Cost: we do not learn about a blocked attack on a user.
- When a first-party endpoint exists (accounts, or the share Worker), turn reporting on there and replace this decision.
