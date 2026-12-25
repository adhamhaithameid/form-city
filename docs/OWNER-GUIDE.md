# What Form City needs from you

| Field | Value |
| --- | --- |
| For | Adham, the owner |
| Date | 2026-12-23 |
| Facts checked | GitHub Sponsors and Buy Me a Coffee pages, on 2026-12-23. Rules can change. |

This file says what only you can do, what the agent does, what we do together, why it is needed, and what it changes.

## 1. The short list

| # | You do | Time | Cost | Without it |
| --- | --- | --- | --- | --- |
| 1 | Try the app on a real phone, and listen to the sound | 30 min | 0 | We do not know the speed on a phone, and nobody has judged the sound |
| 2 | Read the privacy page and the terms | 30 min | 0, or a lawyer | We publish rules that you did not check |
| 3 | Make a free Sentry account for crash reports, and turn on Web Analytics in Cloudflare | 15 min | 0 | We do not know about crashes, or how many people visit |
| 4 | Nothing for a domain: the address is `form-city.adhamhaithameid.is-a.dev` (your decision, 2026-12-24) | - | 0 | - |
| 5 | Interview 10 people, after the public release | 6 hours | 0 | We guess what people want |
| 6 | Say yes or no to the server functions (section 4) | 10 min | see there | Everything stays on the device of the user |

## 2. Payments: not now

You decided on 2026-12-23 that Form City sells nothing now. There is no Pro plan, and the parts for one are out of the app. ADR-0017 keeps the research, and release 0.2.1 keeps the code. So we can come back to it.

**What Polar is:** an online shop for software. It would take the money of customers, handle the tax of each country, and pay you in Egypt. You need no account there until we sell something.

## 3. Tips and donations: only if you want them

A tip is a gift. The customer gets nothing for it, so it needs no Pro plan.

| Service | What it is | Can you take the money out in Egypt? |
| --- | --- | --- |
| **Buy Me a Coffee** (you have an account) | A page where people leave a small tip | **No, as far as we can see.** It pays only through Stripe, and its [list of countries](https://help.buymeacoffee.com/en/articles/6258038-supported-countries-for-payouts-on-buy-me-a-coffee) does not have Egypt. Look at the payout page of your account to be sure |
| **GitHub Sponsors** | The same idea, on your GitHub page | Yes. GitHub [lists Egypt](https://docs.github.com/en/sponsors/getting-started-with-github-sponsors/about-github-sponsors) |

The app has one hidden menu item, "Support Form City". It shows when the build has the address of a page, in `PUBLIC_DONATE_URL`. It works with both services. Do not show it before the payout works, or people give money that you cannot get.

## 4. Things that need a server

Today the app has no server. The survey never leaves the device. That is its strongest promise, and it costs nothing to run. Each function below changes that.

| Function | Why people want it | What it needs | What changes | My advice |
| --- | --- | --- | --- | --- |
| **Accounts** | The same cities on two computers | Login, a database, email for passwords | We hold personal data. We need a deletion process, backups, and a stricter privacy page | Not in 1.0. First see who comes back |
| **Public link to a city** | Send a link in place of a file | The share engine that is parked on `production` | Results are on our server, never the rows | **No** (your decision, 2026-12-24). People share a file, and it opens with the same view |
| **Public gallery** | People find the app | Public links, plus rules and someone who removes bad content | You must look at reports every week | After 100 public cities |
| **Google Sheets link** | No export step | A Google Cloud project, a consent screen, and a review by Google that can take weeks | We ask for access to files. People may refuse | After the interviews. Copy and paste works today |
| **AI with no key** | No setup for the user | A server with your Anthropic key, limits for each user | **You pay for each use.** One bad user can cost you money | Not now: you pay, and nothing brings money in |

### What it costs

Cloudflare has a free plan that is enough for the first users. The paid Workers plan starts at 5 US dollars a month. AI costs about 0.07 US dollars for 100 short answers, by our high guess.

### What I need to start any of them

1. Your "yes" for that function. You decided on 2026-12-18 that sharing stays manual, so I do not start a server without a new decision.
2. For accounts: the support email, and a domain that can send email.
3. For Google Sheets: a Google Cloud project in your name. I give you the exact steps then.

## 5. Optional keys

| Key | What it gives | Where to get it |
| --- | --- | --- |
| Sentry DSN | We see crashes of real users, with no survey data | `sentry.io`, new project, "Browser JavaScript" |
| PostHog key | We see how many cities people build, with no survey data | `posthog.com`, EU region |
| Anthropic API key | I measure how well the AI themes work | `console.anthropic.com`. Put it in your terminal. Do not paste it in the chat |

## 6. What else makes this a full product

Everything that I suggest, in the order of value for work. "Now" means that I build it on the way to 1.0.0.

| # | Suggestion | Why | When |
| --- | --- | --- | --- |
| 1 | Sort written answers by hand | No key, no cost, and full control | **Now** (0.0.12) |
| 2 | The app in many languages | Clubs and schools do not all work in English | **Now** |
| 3 | A plan that people pay for | The way to income | Not now, your decision |
| 4 | Your own logo and colour on pictures and reports | A club shows its own name | Later |
| 5 | A report to print or save as PDF | Teachers and managers want paper | **Now** |
| 6 | Works with no internet, and installs like an app | Talks happen in rooms with bad Wi-Fi | **Now** |
| 7 | Privacy page, terms, and a contact | The law asks for them | **Now** |
| 8 | A demo choice: cafe, course, event | People understand the app before they have data | **Now** |
| 9 | Public link to a city | People send links, not files | No, your decision (2026-12-24) |
| 10 | A picture of one question for social media | Each picture brings new people | After 1.0 |
| 11 | Compare two surveys, last year and this year | The question that every club asks | After 1.0 |
| 12 | Discount for schools | Your first users are students | If we sell something |
| 13 | Templates of Google Forms that fit the app well | A good survey makes a good city | After the interviews |
| 14 | Accounts, gallery, Google Sheets, AI with no key | See section 4 | After your decision |

## 7. The way to 1.0.0

Each pull request is one release, and it has a weight. The weight is added to the version.

| Weight | For |
| --- | --- |
| 1 or 2 | A small change |
| 3 | A normal feature, or an important fix |
| 4 or 5 | Heavy, and necessary for the public release |

**Where we are.** 51 pull requests were merged up to 2026-12-23, so the count starts at 0.5.1. (The numbers on GitHub go to 53, because two were closed and never merged.) Release 0.5.4 had the weight 3, and 0.5.8 (quick on weak computers and phones) has the weight 4. Release 0.6.3 (walking by touch, and the phone screen) has the weight 5. Release 0.6.7 (the first visit, and more shapes of form exports) has the weight 4. Release 0.7.2 (compare two surveys) has the weight 5. Release 0.7.4 (a picture of one question) has the weight 2. Release 0.7.8 (keyboard and screen reader) has the weight 4. Release 0.8.1 (security check, and reports of crashes) has the weight 3. Release 0.8.4 (a shared file opens with the same view) has the weight 3. Release 0.8.7 (a city file opens at once, and reports of problems) has the weight 3. Release 0.9.2 (a sharp picture, better sound and controls, and an endless world) has the weight 5. Release 0.9.3 (the sound button does not stop the app) has the weight 1. Release 0.9.4 (the table, the report, and the flat map) has the weight 1. Release 0.9.5 (speed, the car, the gull, the roads, and the inside of a building) has the weight 1. We need 5 more to reach 1.0.0.

**The plan, every recommendation, and the questions for you** are in `docs/WAY-TO-1.0.md`.

The home page does not change before the public release (your decision, 2026-12-23).
