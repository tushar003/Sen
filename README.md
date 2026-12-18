# Sen

Sen is a household expense tracker for Indian families. Everyone in the household adds what they spend, and Sen shows where the month's money went: by category and by person, in rupees.

Sen is a phone-first web app. It can be installed to the home screen like an app. On a computer it shows as a phone-width column.

## Status

Sen works on one phone. One person creates the household and records everyone's spending, picking who paid each time. Family members can't join from their own phones until sync is added.

| Part | Status |
|------|--------|
| Money, date, ledger and household logic, with tests | Done |
| Storage in the browser | Done |
| Screens: start, home, add expense, report, household | Done |
| Installable to the home screen (PWA) | Done |
| End-to-end tests in a real browser | Next |
| Sync between family members' phones | Later |

## What Sen does

- **Expenses** have an amount, a category, a date, who paid, how they paid (UPI, card, bank or cash) and an optional note. Adding one takes a single screen and is meant to take under 10 seconds.
- **ATM withdrawals** move money into the member's cash wallet. They are not spending.
- **Transfers** are credit card bill payments or money passed between members. They are never counted as spending. Cash handed from one member to another moves between their cash wallets.
- **Cash wallets** track each member's cash: ATM withdrawals − cash expenses ± cash handed over. A wallet starts at ₹0 and can go below zero, which usually means an ATM withdrawal wasn't recorded.
- **Monthly report** shows bars of spending by category and by person. Each month is a calendar month in Indian Standard Time.
- **Household** has up to 6 members. The creator can add family members who haven't joined yet, and anyone can still be picked as the one who paid. Categories are shared by the household and can be added, renamed or hidden.

## Run it locally

You need [Node.js](https://nodejs.org/) **20.19 or newer** (or 22.12 or newer) and npm, which comes with Node. Check what you have with `node --version`.

```sh
git clone https://github.com/tushar003/Sen.git
cd Sen
npm install
npm run dev
```

Open the address it prints, usually http://localhost:5173.

To try it on your phone, connect the phone to the same Wi-Fi as your computer and run:

```sh
npm run dev -- --host
```

Then open the "Network" address it prints in your phone's browser.

Data is stored in your browser only, so each browser and phone keeps its own data. Safari may clear it after 7 days unless the app has been added to the Home Screen.

## Tests and checks

| Command | What it does |
|---------|--------------|
| `npm test` | Runs the unit tests and the acceptance test |
| `npx jest src/domain/ledger.test.ts` | Runs one test file |
| `npx jest -t "cash wallet"` | Runs the tests whose names match |
| `npm run typecheck` | Type-checks the app and the tests |
| `npm run lint` | Lints the code with oxlint |
| `npm run build` | Builds the production site into `dist/` |
| `npm run preview` | Serves the production build locally |

The acceptance test checks Sen's totals against a sample month whose totals were worked out by hand. The month has 30 expenses, 2 ATM withdrawals and a card bill payment. You can read it in [docs/test-month.md](docs/test-month.md).

## How it's built

- React, TypeScript and Vite, with react-router for navigation.
- Jest and React Testing Library for tests, and Playwright for end-to-end tests.
- Charts are plain HTML and CSS bars, with no chart library.

Some rules hold throughout the code:

- **Money is whole paise**, never decimals: ₹12.50 is stored as `1250`. Amounts are shown with Indian digit grouping, such as ₹1,00,000.00.
- **The calculations live in plain functions** with no UI, in `src/domain/`. These are the monthly totals, the per-category and per-person totals, and the cash wallets. The screens call these functions; they don't compute money themselves.
- **Storage sits behind an interface** in `src/storage/`. Today it uses the browser's localStorage. An online database can replace it later without changing the screens.

```
src/
  domain/    money, dates, ledger and household logic, with tests
  storage/   the Store interface, plus browser and in-memory versions
docs/        the hand-checked test month
```
