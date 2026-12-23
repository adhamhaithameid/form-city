# What Form City needs from you

| Field | Value |
| --- | --- |
| For | Adham, the owner |
| Date | 2026-12-23 |
| Facts checked | Polar, Paddle, Lemon Squeezy, and GitHub Sponsors pages, on 2026-12-23. Prices and rules can change. |

This file says what only you can do, what the agent does, what we do together, why it is needed, and what it changes.

## 1. The short list

Do these in order. Only the first three are needed to take money.

| # | You do | Time | Cost | Without it |
| --- | --- | --- | --- | --- |
| 1 | Open a Polar account and make two products | 45 min, plus their review | 0, then 5% + 50¢ for each sale | Nobody can subscribe. The plans page says "soon" |
| 2 | Join GitHub Sponsors | 30 min, plus their review | 0 | No donation button |
| 3 | Give one support email address | 5 min | 0 | No contact on the privacy and terms pages. Polar asks for one too |
| 4 | Read the privacy page and the terms | 30 min | 0, or a lawyer | We publish rules that you did not check |
| 5 | Choose a domain | 20 min | about 10 to 15 US dollars a year | The address stays `form-city.adhamhaithameid.is-a.dev` |
| 6 | Try the app on a real phone | 20 min | 0 | We do not know the speed on a phone |
| 7 | Interview 10 people | 6 hours | 0 | We guess what people want |
| 8 | Say yes or no to accounts (section 4) | 10 min | see there | Everything stays on the device of the user |

## 2. Payments

### 2.1 Why Polar

A small seller must not handle tax in 100 countries. A "merchant of record" is the shop on paper: it sells, takes the tax, and pays you.

| Service | Pays to Egypt | Notes |
| --- | --- | --- |
| **Polar** (recommended) | Yes, in their list of payout countries | 5% + 50¢ for each payment on the free plan. It makes licence keys, and a web page may check a key with no secret. So we need no server |
| Paddle | Egypt is not on their list of unsupported countries | Good, but it has no simple licence check, so we need a server |
| Lemon Squeezy | Egypt is in their list | A third party says that the service may close. We did not confirm this. Too risky for a new product |
| Stripe alone | Not for sellers in Egypt, as far as we know | You also handle all tax yourself |

Sources: [Polar countries](https://polar.sh/docs/merchant-of-record/supported-countries), [Polar fees](https://polar.sh/docs/merchant-of-record/fees), [Polar licence keys](https://polar.sh/docs/features/benefits/validate-license-keys), [Paddle countries](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle), [Lemon Squeezy countries](https://docs.lemonsqueezy.com/help/getting-started/supported-countries).

### 2.2 What you do, step by step

1. Go to `polar.sh` and sign in with GitHub. Make an organization with the name "Form City".
2. Open **Finance** and set up the payout account. Choose Egypt. They ask for your legal name, your ID, and your bank account.
3. Open **Catalog**, then **Benefits**. Make a benefit of the type **License Keys**. Prefix: `CITY`. Turn on **Limit Activations** with 3, and let the customer remove a device.
4. Make a product "Form City Pro, monthly" with that benefit. Then make "Form City Pro, yearly" with the same benefit.
5. For each product, open **Checkout links** and make one link.
6. Send me these four values. **None of them is a secret:**
   - the organization ID (Settings, Identifiers)
   - the benefit ID
   - the checkout link for one month
   - the checkout link for one year

**Do not send me** an access token, your bank details, or your ID.

### 2.3 What I do

- The plans page, the "Enter your key" dialog, the check of the key, and the Pro functions. They are in the app and they stay hidden until your four values are there.
- A test purchase in the Polar sandbox with you, before the real one.

The app is ready for the four values. I put them in the build as `PUBLIC_POLAR_ORG`, `PUBLIC_POLAR_BENEFIT`, `PUBLIC_POLAR_MONTH`, and `PUBLIC_POLAR_YEAR`, and the donation page as `PUBLIC_DONATE_URL`. Then "Plans" and "Support Form City" show in the menu.

### 2.4 What we do together

- Choose the prices. My proposal: **6 US dollars a month, or 48 a year.** Polar takes 80 cents of a 6 dollar payment, and 2.90 of a 48 dollar payment. So a yearly plan is much better for both sides.
- One real purchase with your own card, then a refund.

### 2.5 How this changes the project

- The app stays free for everything that is free today. Pro adds new things, so nobody loses anything.
- The licence of the code (PolyForm Noncommercial) lets others read and use the code with no business use. You own the code, so you may sell.
- A person with technical skill can get round a check that runs in the browser. For a small price that is normal. A strict check needs accounts and a server.
- Income is taxable in Egypt. Ask an accountant once. I cannot give you tax advice.

## 3. Donations

Polar does not allow donations. GitHub Sponsors does, and [Egypt is supported](https://docs.github.com/en/sponsors/getting-started-with-github-sponsors/about-github-sponsors).

1. Go to `github.com/sponsors/accounts` and join with your account.
2. Fill in the profile, the bank account, and the tax form. Turn on two-factor login.
3. Make three amounts, for example 3, 10, and 25 US dollars, and allow one-time payments.
4. Tell me when the page is public.

I turn on the "Support" link in the menu and the "Sponsor" button on GitHub. Until then both stay hidden.

## 4. Things that need a server

Today the app has no server. The survey never leaves the device. That is its strongest promise, and it costs nothing to run. Each function below changes that.

| Function | Why people want it | What it needs | What changes | My advice |
| --- | --- | --- | --- | --- |
| **Accounts** | The same cities on two computers | Login, a database, email for passwords | We hold personal data. We need a deletion process, backups, and a stricter privacy page | Not in 1.0. First see who pays |
| **Public link to a city** | Send a link in place of a file | The share engine that is parked on `production` | Results are on our server, never the rows | **First function after 1.0.** It makes the app spread |
| **Public gallery** | People find the app | Public links, plus rules and someone who removes bad content | You must look at reports every week | After 100 public cities |
| **Google Sheets link** | No export step | A Google Cloud project, a consent screen, and a review by Google that can take weeks | We ask for access to files. People may refuse | After the interviews. Copy and paste works today |
| **AI with no key** | No setup for the user | A server with your Anthropic key, limits for each user | **You pay for each use.** One bad user can cost you money | Only for Pro, with a monthly limit, after accounts |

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
| 3 | Plans page, licence key, and Pro functions | The way to income | **Now** |
| 4 | Your own logo and colour on the city (Pro) | A club or company shows its own name | **Now** |
| 5 | A report to print or save as PDF | Teachers and managers want paper | **Now** |
| 6 | Works with no internet, and installs like an app | Talks happen in rooms with bad Wi-Fi | **Now** |
| 7 | Privacy page, terms, and a contact | The law asks for them, and Polar does too | **Now** |
| 8 | A demo choice: cafe, course, event | People understand the app before they have data | **Now** |
| 9 | Public link to a city | People send links, not files | After 1.0 |
| 10 | A picture of one question for social media | Each picture brings new people | After 1.0 |
| 11 | Compare two surveys, last year and this year | The question that every club asks | After 1.0 |
| 12 | Discount for schools | Your first users are students | With the first sales |
| 13 | Templates of Google Forms that fit the app well | A good survey makes a good city | After the interviews |
| 14 | Accounts, gallery, Google Sheets, AI with no key | See section 4 | After your decision |

## 7. The way to 1.0.0

Each pull request is one release. The number is a counter with one digit in each place: after 0.2.9 comes 0.3.0, and after 0.9.9 comes 1.0.0.

| Release | Content |
| --- | --- |
| 0.0.12 | Sorting by hand, automatic releases, and this guide |
| 0.0.13 | The app reads surveys in 35 languages |
| 0.1.5 | The interface in 35 languages |
| 0.1.6 | Graphics like a game: shadows, reflections, light rays |
| 0.1.7 | Data centre, small houses, more structures, and better roads |
| 0.1.8 | Machines that build a house, and cranes that build a new city |
| 0.1.9 | A sound system with places in 3D |
| 0.2.0 | Offline use, install, privacy, terms, and an icon |
| 0.2.1 | Plans, licence key, donations, logo and colour, the report, and more demos |
| **1.0.0** | Last checks, then the public deploy |

The deploy does not need your accounts. If Polar or GitHub Sponsors is not ready on that day, those buttons stay hidden, and 1.0.1 turns them on.
