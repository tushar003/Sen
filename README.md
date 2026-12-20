# Sen

Sen is a household expense tracker for Indian families. Everyone in the household adds what they spend, and Sen shows where the month's money went: by category and by person, in rupees.

Sen is a phone-first web app. It can be installed to the home screen like an app. On a computer it shows as a phone-width column.

## Status

One person creates the household and gets a 6-digit code. Family members join with that code on their own phones and pick their name. Everyone sees the same spending, because the household is kept in a Postgres database on the server.

| Part | Status |
|------|--------|
| Money, date, ledger and household logic, with tests | Done |
| Screens: start, home, add expense, report, household | Done |
| Installable to the home screen (PWA) | Done |
| Database (Postgres on Netlify) and joining with a code | Done |
| End-to-end test with two phones in a real browser | Done |
| Live updates and offline use | Not planned yet |

## What Sen does

- **Expenses** have an amount, a category, a date, who paid, how they paid (UPI, card, bank or cash) and an optional note. Adding one takes a single screen and is meant to take under 10 seconds.
- **ATM withdrawals** move money into the member's cash wallet. They are not spending.
- **Transfers** are credit card bill payments or money passed between members. They are never counted as spending. Cash handed from one member to another moves between their cash wallets.
- **Cash wallets** track each member's cash: ATM withdrawals − cash expenses ± cash handed over. A wallet starts at ₹0 and can go below zero, which usually means an ATM withdrawal wasn't recorded.
- **Monthly report** shows bars of spending by category and by person. Each month is a calendar month in Indian Standard Time.
- **Joining**: anyone with the household's 6-digit code can join from their phone, as an existing member or as someone new. After 10 wrong codes in an hour, joining from that network pauses for the hour. "New code" stops the old code working for new joins; phones that already joined stay in. Leaving signs a phone out, and the household stays for everyone else.
- **Household** has up to 6 members. The creator can add family members who haven't joined yet, and anyone can still be picked as the one who paid. Categories are shared by the household and can be added, renamed or hidden.

## Run it locally

You need [Node.js](https://nodejs.org/) **20.19 or newer** (or 22.12 or newer) and npm, which comes with Node. Check what you have with `node --version`.

```sh
git clone https://github.com/tushar003/Sen.git
cd Sen
npm install
npm run dev:full
```

`dev:full` runs the app, the API and a local Postgres database together, using the Netlify CLI. Open http://localhost:8888.

The first time on a new machine, apply the database schema while `dev:full` is running:

```sh
npm run db:migrate
```

`npm run dev` on its own (http://localhost:5173) serves only the screens, with no API, so creating or joining a household will fail there.

## Tests and checks

| Command | What it does |
|---------|--------------|
| `npm test` | Runs the unit, database and acceptance tests |
| `npm test -- server/db/repo.test.ts` | Runs one test file |
| `npm test -- -t "cash wallet"` | Runs the tests whose names match |
| `npm run test:e2e` | Two phones in a real browser against `dev:full`: create, join, add, see each other's entries |
| `npm run typecheck` | Type-checks the app, the tests and the server |
| `npm run lint` | Lints the code with oxlint |
| `npm run build` | Builds the production site into `dist/` |
| `npm run preview` | Serves the production build locally |

The acceptance test checks Sen's totals against a sample month whose totals were worked out by hand. The month has 30 expenses, 2 ATM withdrawals and a card bill payment. You can read it in [docs/test-month.md](docs/test-month.md). The same month is also saved through the database and read back, and must give the same totals.

The database tests run against a real Postgres engine (PGlite) inside Jest, so they need no Docker and no network.

## How it's built

- React, TypeScript and Vite, with react-router for navigation.
- **Postgres** (Netlify Database) for storage. Household data is relational, with members, categories and entries linked together, and the totals are sums. So a SQL database fits better than a document (NoSQL) store. The schema enforces whole-paise amounts and each entry kind's fields.
- An API in one Netlify Function. The browser never connects to the database.
- Jest and React Testing Library for tests, and Playwright for end-to-end tests.
- Charts are plain HTML and CSS bars, with no chart library.

Some rules hold throughout the code:

- **Money is whole paise**, never decimals: ₹12.50 is stored as `1250`. Amounts are shown with Indian digit grouping, such as ₹1,00,000.00.
- **The calculations live in plain functions** with no UI, in `src/domain/`. These are the monthly totals, the per-category and per-person totals, and the cash wallets. The screens call these functions; they don't compute money themselves.
- **Storage sits behind an interface** in `src/storage/`. The app uses `apiStore`, which calls the API; the tests use an in-memory version. The phone keeps only its sign-in token, and the server keeps only a hash of it.

```
src/
  domain/      money, dates, ledger and household logic, with tests
  storage/     the Store interface: API and in-memory versions
server/        the API and the database layer (repo.ts), with tests
netlify/
  functions/   the API as a Netlify Function
  database/    SQL migrations (the schema)
e2e/           Playwright two-phone test
docs/          the hand-checked test month
```
