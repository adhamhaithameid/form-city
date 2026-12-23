# ADR-0013: The interface in 35 languages

| Field | Value |
| --- | --- |
| Status | Accepted (owner decision, 2026-12-23). It replaces the answer to Q8. |
| Date | 2026-12-23 |

## Context

The owner wants as many languages as possible, and each one must have every text. The app is static, and its code is near the size limit.

## Decision

- The English text is the key: `t('Close')`. The source stays readable, and a missing text shows English. A note after a bar tells translators the meaning: `t('Clear|weather')`.
- Each language is one JSON file in `apps/web/src/lib/i18n/locales`. The browser loads only the file of the chosen language, about 8 kB. We add no library: `Intl` gives plural forms, numbers, dates, and lists.
- `scripts/messages.mjs` reads the source and lists all texts. A unit test fails when a language misses a text, keeps an old one, loses a `{name}`, or lacks a plural form.
- A file has a size limit of 12 kB (gzip) in `pnpm check:size`. The limit for code does not change.
- Numbers use Latin digits in all languages, as the signs in the city do.
- The home page, the changelog, and the studio stay in English.

## Consequences

- A new text needs 34 translations in the same pull request.
- Claude made the translations. No native speaker checked them. Corrections change one JSON file.
- Labels that the data core makes in English ("Section 1", "Other", "Week of 3 Mar") change on the screen only (`labels.ts`). Saved files stay the same in every language.
