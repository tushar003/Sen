# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

Sen is a household expense tracker for Indian families. As of 2026-12-18 this folder has no code yet; only decisions and a prototype exist. When you scaffold the project, replace the "Commands" section below with the real commands.

- Working UI prototype (the reference for screens and behaviour): https://claude.ai/artifact/6w23ubmLL77qzA9ZzaUtyY
- Design canvas with every screen and the usability-test script: https://claude.ai/artifact/NoTkrJMdj9bjGYPM9JAmh7

## Stack (decided; the original brief said React Native/Expo, which is superseded)

- Web app: React + Vite + TypeScript. Phone-first; on desktop it is a centred phone-width column.
- Installable as a PWA: a web manifest and icons only. Ask before adding a service worker or offline mode.
- Tests: Jest (with ts-jest), React Testing Library, and Playwright (dev only) for screenshots and end-to-end checks.
- Routing: react-router.
- Hosting: Netlify, on the user's account, deployed from the Mac with netlify-cli. Deploy only when the user says "deploy": that is their go-ahead, and the `deploy` skill (`.claude/skills/deploy/`) has the steps. Never deploy on your own initiative.
- Storage: Supabase is ON HOLD. Keep data in browser storage behind a storage interface, so a Supabase implementation can replace it later without touching the UI. The Supabase client package is not yet approved.
- Charts are plain HTML/CSS bars; no chart library.
- Ask before adding any package not listed here.

## Commands

- `npm run dev`: dev server. Add `-- --host` to open it on a phone over the LAN.
- `npm test`: Jest, which runs the unit tests and the acceptance test.
  - Run one file with `npx jest src/domain/ledger.test.ts`.
  - Run one test by name with `npx jest -t "cash wallet"`.
- `npm run typecheck`: type-checks both the app and the tests. ts-jest only transpiles and does not type-check, so run this as well as `npm test`.
- `npm run lint`: lints with oxlint, the Vite template's linter.
- `npm run build`: runs `tsc -b` and then builds with Vite.
- `npm run test:e2e`: Playwright.
- `npm run check`: runs typecheck, lint, tests and build. Every deploy runs it first.
- `npm run deploy`: runs the check, then publishes `dist/` to Netlify production. `npm run deploy:preview` publishes to a draft URL instead.

TypeScript is pinned to 6.x because ts-jest doesn't support TypeScript 7 yet. Don't upgrade it until ts-jest does.

## Layout

- `src/domain/`: UI-free logic.
  - `money.ts`: parsing paise and formatting INR.
  - `dates.ts`: IST dates and months.
  - `ledger.ts`: totals and cash wallets.
  - `household.ts`: members and categories.
  - `entryDraft.ts`: turns the add/edit form into an entry, and validates it.
- `src/storage/`: the `Store` interface and its implementations, `localStore` and `memoryStore`.
- `src/state/`: `AppProvider` holds the app state and saves it through the `Store`. Screens read it with `useApp()` or `useHousehold()`.
- `src/screens/`: one file per screen. Routes are in `src/App.tsx`. Which routes exist depends on whether this device has a household, and `/create` forwards to `/ready` once one exists.
- `src/test/renderApp.tsx`: renders the whole app for React Testing Library, with an in-memory store and a fixed "today".
- `scripts/make-icons.mjs`: regenerates the PNG app icons in `public/` with Playwright. Keep its design in step with `public/favicon.svg`.
- Join with a code is a placeholder until sync exists. Leaving a household deletes its data from the device, and the confirmation says so.
- `src/domain/__fixtures__/testMonth.ts` and `docs/test-month.md`: the acceptance test month. Keep the two in step.

## Architecture rules

- Money is always integer paise (₹12.50 → 1250), never floats. Parse user input as a string into paise; format only for display.
- Display INR with Indian digit grouping: ₹1,250.00, ₹1,00,000.00.
- Business logic lives in plain, UI-free TypeScript functions with Jest unit tests: monthly totals, totals per category and per person, and cash-wallet balances. Components call these functions; they don't compute money themselves.
- Months are calendar months in IST.

## Domain rules

- Entry kinds:
  - `expense`: amount, category, date, paid-by member, payment mode (UPI / card / bank / cash), optional note.
  - `atm`: an ATM withdrawal. It moves money into the member's Cash wallet and is not spending.
  - `transfer`: a credit card bill payment, or money between members. It is never spending. A cash transfer between members moves money from one Cash wallet to the other.
- Personal/Household was removed after prototype feedback. Expenses do not store it, and there is no filter for it.
- Cash wallet = ATM withdrawals − cash expenses ± cash transfers between members. It starts at ₹0, may go negative, and is then shown in red.
- Household: created with a household name, the creator's name and other members' names (max 6 members). Others join with a 6-digit code and pick their existing name, or join as a new member. Members who haven't joined can still be chosen as the payer. No login screen; each device gets an anonymous account once sync exists.
- Adding an expense: one screen, amount first; defaults are today's date, the last-used payment mode and the current member as payer. Target: under 10 seconds.
- Categories: Groceries, Rent, House help, Utilities, School fees, Shopping, Clothes, Eating out, Transport, Gym, Misc. They are shared by the household and can be added, renamed or hidden, never deleted.
- Anyone can edit or delete any entry; delete asks for confirmation.
- Out of scope for v1: statement import, duplicate detection, SMS or Account Aggregator capture, budgets, reminders.

## Acceptance check

Totals must match a hand-calculated test month of 30 expenses, including 2 ATM withdrawals and 1 credit card bill payment. Claude drafts that month as a test fixture; the user checks the expected totals before they become the test's expected answers.

## Working agreements

- Ask before building anything not covered here.
- Commit at milestones (git is not initialised yet; run `git init` when scaffolding).
- When reporting work, list what was verified and what was not.
