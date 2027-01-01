# Sen pain-point bank

Source: 50 **simulated** buyer interviews run by AI agents on 2027-01-01 (see [README.md](README.md)). These are personas, not real users. Quotes below are the personas' words, copied verbatim from `raw/`, with the buyer id. Use them for the family's language; never show them as reviews.

"Solved today" means the committed app: repo HEAD `33b4699` (branch `feature/wallets`). Evidence lines name the feature and the matching section of the seller's fact sheet (`facts.md`, in the interview scratch folder; it describes the polished scratch copy, so anything that exists only there is called out). Whether HEAD is what's deployed on Netlify right now was not checked.

Counts are how many of the 50 families felt the pain, from a hand coding of each family's pain, questions, objections and reactions. The full coding table is at the end. A family can have several pains.

**Verdicts overall:** buy 3 (B07, B36, B49) · try free 16 · not now 10 · no 21.

## Ranked pains at a glance

| # | Pain | Families | Solved today |
|---|------|---------:|--------------|
| 1 | [Earning or living away, can't see home's spending](#1-earning-or-living-away-cant-see-homes-spending) | 10 | **Yes** |
| 2 | [Cash spending is invisible](#2-cash-spending-is-invisible) | 10 | **Yes** for ATM cash; **partly** for cash from a shop or business |
| 3 | [Nobody can say where the month's money went](#3-nobody-can-say-where-the-months-money-went) | 9 | **Yes** (for what is typed in) |
| 4 | [Elders or the main spender can't or won't type](#4-elders-or-the-main-spender-cant-or-wont-type) | 9 | **Partly** |
| 5 | [Money runs out before the month does](#5-money-runs-out-before-the-month-does) | 8 | **Yes** (monthly only) |
| 6 | [Who put in what, and is it fair?](#6-who-put-in-what-and-is-it-fair) | 7 | **Partly** (shows contributions and who paid; no settle-up) |
| 7 | [Festivals, weddings and big goals blow the budget](#7-festivals-weddings-and-big-goals-blow-the-budget) | 7 | **Yes** (no goal targets) |
| 8 | [Home money tangled with shop, farm or office money](#8-home-money-tangled-with-shop-farm-or-office-money) | 7 | **No** |
| 9 | [The one running the house has to explain every rupee](#9-the-one-running-the-house-has-to-explain-every-rupee) | 6 | **Yes** |
| 10 | [Tracking dies because one person does it all](#10-tracking-dies-because-one-person-does-it-all) | 5 | **Partly** |
| 11 | [Need totals over a year (medical, tax, retirement, legal)](#11-need-totals-over-a-year-medical-tax-retirement-legal) | 4 | **Partly** |
| 12 | [Who owes whom (flatmates, joint kitchens)](#12-who-owes-whom-flatmates-joint-kitchens) | 4 | **No** |
| 13 | [Income isn't monthly (weekly wages, seasons, harvest)](#13-income-isnt-monthly-weekly-wages-seasons-harvest) | 3 | **No** |
| – | No real pain; current method works | 7 | – (B02, B13, B17, B23, B33, B41, B48) |

---

## 1. Earning or living away, can't see home's spending

- **In their words**
  - "This is exactly my problem — if my parents will actually use it. Big if." (B06, NRI in Dallas)
  - "If Rajeev sees it himself, no more questions every Friday call." (B49, husband in Saudi Arabia)
  - "The fact that Prakash sees the same screen without me is the whole point. Does it actually work abroad?" (B18, husband in Singapore)
  - "Sanjay can see from Dubai, no number needed — great." (B11, after the seller's answers)
- **Who feels it:** Gulf and overseas earners with family in India (B06, B11, B18, B49); adult children in another city watching parents or a sibling (B21, B27, B35, B37, B39, B44).
- **How often:** 10 of 50. This segment gave the highest prices (B06 ₹1,500, B11 ₹999, B49 ₹999 a year) and two of the three "buy" verdicts came from families where someone is away (B49) or the earner reads, not writes (B07).
- **Solved today: Yes.** Every phone that joins with the 6-digit code sees the same household: entries, History, Report. No phone number is needed, Indian or foreign, so it works from Dubai, Saudi, Singapore or the US. It refreshes on open, on focus and every 30 seconds (not instant push). A monthly remittance is entered as a **Contribute**. (facts.md › Accounts, joining, devices; › Entries › Contribute.)
- **Careful:** the people at home must still type the spends. Elders may feel watched (B06's mother, B27, B35): don't frame it as "keep an eye on your parents".
- **Ad angle:** "Working in Dubai? See home's month on your phone, without asking."

## 2. Cash spending is invisible

- **In their words**
  - "The cash wallet is the missing piece in my sheet. Interesting." (B26)
  - "Cash wallet plus per-person view fills the hole in my sheet." (B26, after answers)
  - "Cash wallet is a good idea, but we don't use ATM. Imran brings cash from the shop." (B15)
  - "Cash wallet is nice… but my husband gives me cash from the galla, not from ATM. Where does that go?" (B04)
- **Who feels it:** cash-heavy homes (B04, B12, B15, B24), families where cash goes to a parent, cook or driver (B10, B25, B28), spreadsheet keepers whose cash never gets recorded (B26), and the ledger-minded who want cash to tally (B23). Also B06 (worries about cash leaks at his parents' house).
- **How often:** 10 of 50.
- **Solved today: Yes for ATM cash; partly for cash from a shop or business.** Record an **ATM withdrawal** (Household → Cash) and every cash expense comes out of the **Cash** wallet, so the family sees how much cash should be left. It isn't counted as spending. Cash from a shop till has no plain button: today it's a Contribute then an ATM withdrawal (B04 called this "Too twisted"). There is **one shared Cash wallet for the household, not one per person**, and there's no "reconcile with the drawer" step. (facts.md › Entries › Move; › Wallets.)
- **Ad angle:** "Went to the ATM? Sen keeps count of the cash at home."

## 3. Nobody can say where the month's money went

- **In their words**
  - "If this shows him exactly where his ₹50,000 went, I'll use it every day." (B07)
  - "Rajesh sees the pie on his own phone — that's what I wanted." (B07, after answers)
  - "Will it show me where I'm overspending — like an alert?" (B50)
  - "Bahus can see totals — nice" (B34, after answers)
- **Who feels it:** card- and delivery-heavy couples (B01, B16, B25), homemakers and the earners who ask them (B07, B15, B49), impulse spenders (B50), the NRI earner (B06), joint-family women without visibility (B34).
- **How often:** 9 of 50 named it directly; it sits under most other pains.
- **Solved today: Yes, for what the family types in.** The Report shows spending by category as a pie and ranked list, month by month (last 12 months) or day by day, plus spending per person. History shows every entry by day with filters for wallet, person and category. (facts.md › Report; › History.) It's manual: there is no SMS, UPI or bank reading, so busy high-volume households may not keep it up (B01: 60+ orders a month; B25: "If it's not automatic, we won't do it.").
- **Ad angle:** "End of the month: see where it all went, by category and by person."

## 4. Elders or the main spender can't or won't type

- **In their words**
  - "Mummy-ji keeps the diary and I type it — that works." (B14, after answers)
  - "Grandparents can leave and rejoin, and Amma just tells me." (B46, after answers)
  - "I can add for Ammi, good. But seven of us, no Bengali, and Ammi can't read it." (B15, after answers)
  - "I can't type on this small screen. Can I just send a voice note?" (B06's father)
- **Who feels it:** multigenerational homes where a grandparent pays for things (B14, B46), parents without a smartphone (B04, B19), elders who won't type (B06, B10, B27, B37), a mother who handles the cash but can't read English (B15).
- **How often:** 9 of 50.
- **Solved today: Partly.** Anyone in the household can record a spend and pick **Paid by** for any member, including members who never joined on a phone, so Dadi needs no phone or account. (facts.md › Entries › Expense "Paid by (any member, joined or not)".) Not solved: no voice entry, no large-text mode, English only, no helpline.
- **Ad angle:** "Dadi paid? Tap Dadi. She doesn't need a phone."

## 5. Money runs out before the month does

- **In their words**
  - "If I enter my salary as Contribute, the bar turns red at 20%. That's enough for me." (B05, after answers)
  - "Amber at 40%, red at 20% is good enough warning." (B32, after answers)
  - "Adding yesterday's is easy, and the remaining number daily is what Irfan asks for." (B28, after answers)
  - "Monthly? I get paid every week. And my phone has no space." (B12: the limit)
- **Who feels it:** tight-budget salaried homes (B05, B28, B32), families with loans or fees (B19, B44), a shop family where the wife "never knows what's left by the 20th" (B04), a household under strain (B24), weekly earners (B12).
- **How often:** 8 of 50.
- **Solved today: Yes, for monthly income.** Home shows one big number, **Remaining this month**, against what was available, with a bar that turns **amber at 40% left and red at 20%**, and "N days to go". It needs the money coming in to be entered as **Contribute** (salary, or what the earner hands over). (facts.md › Home.) Not solved: no alert or message (you see it when you open the app), no weekly or seasonal mode.
- **Ad angle:** "Know what's left before the 20th, not after."

## 6. Who put in what, and is it fair?

- **In their words**
  - "Contributions model is exactly how we work: I put 30, he puts 40. I like that." (B36)
  - "Each person's contribution vs spend is right there." (B36, after answers)
  - "Can we see who contributed more this month? Fairness matters." (B09)
  - "Plain numbers, no judgement — good." (B47, after answers)
- **Who feels it:** two-earner couples who pool money (B09, B14, B36), parents and a grown son sharing a kitchen (B47), grandparents paying quietly (B46), a first-jobber giving money at home (B29), joint families (B08).
- **How often:** 7 of 50.
- **Solved today: Partly.** Each member taps **Contribute** for what they put into the Household wallet; the month's statement lists contributions per person, and the Report shows spending per person. (facts.md › Entries › Contribute; › Report.) Not solved: no split rules (60/40), no "who owes whom", no settle-up; a joint family of 9–11 doesn't fit in 6 members.
- **Ad angle:** "You put in 30, I put in 40. Sen shows both, plainly."

## 7. Festivals, weddings and big goals blow the budget

- **In their words**
  - "Cute! I like the Goa trip wallet — we'd make a Car fund one." (B09)
  - "The Diwali wallet idea is good. We put aside for Sankranti and weddings." (B30)
  - "PS5 wallet, yes!" (B43's son, after answers)
  - "Insurance wallet trick is clever." (B21, after answers)
- **Who feels it:** families saving for a car, house or baby (B09, B16, B26), festival and wedding season households (B30), parents teaching kids to save (B43), retirees spreading yearly bills (B21), impulse spenders with no savings (B50).
- **How often:** 7 of 50.
- **Solved today: Yes, without targets.** **Set-aside wallets** (up to 10 open): move money from Household into "Diwali" or "Goa trip" and it stops counting as money to spend this month; moving money isn't counted as spending, and spending from a set-aside wallet is kept out of "Spent this month". (facts.md › Wallets; › Home.) Not solved: no goal amount or progress bar (asked by B09, B26, B43).
- **Ad angle:** "Diwali money, kept aside, so it isn't spent by the 15th."

## 8. Home money tangled with shop, farm or office money

- **In their words**
  - "No income, no profit. It's for home, not my tiffin." (B45, after answers)
  - "One household per phone and not for business. Fine, not for us." (B31, after answers)
  - "Office reimbursements — can I mark them so they don't count as family spending?" (B38)
- **Who feels it:** kirana, tiffin, stall, guesthouse and farm families (B04, B15, B22, B31, B42, B45); a salesman with office claims (B38).
- **How often:** 7 of 50.
- **Solved today: No.** No income or profit tracking, one household per phone, no business mode. (facts.md › Limitations.) **Do not advertise.**

## 9. The one running the house has to explain every rupee

- **In their words**
  - "If it shows where ₹15,000 goes, he'll stop asking me." (B28)
  - "Kavita feels judged; wants proof of where money went." (B07, persona note)
  - "But at least I stop sending screenshots." (B18, after answers)
  - "Works from Saudi, my transfer as Contribute, Usha can add at night. Every answer yes except Malayalam." (B49's husband, after answers)
- **Who feels it:** homemakers running the house on money handed over (B07, B28, B49), a wife sending screenshots abroad (B18), a doctor preparing summaries for video calls (B11), a son who finds it awkward to ask his parents (B06).
- **How often:** 6 of 50. Small, but it produced two of the three "buy" verdicts (B07, B49).
- **Solved today: Yes.** The earner opens Sen on their own phone and sees the same month, the pie and every entry; nobody has to send a screenshot or a list. Past days can be added at night with the right date. (facts.md › Accounts; › Report; › Entries "date defaults to today".) Careful: anyone can edit or delete any entry and there's no change history (B07, B24 asked): don't claim "proof" or "a record nobody can change".
- **Ad angle:** "No more 'where did the money go?' He can see it himself."

## 10. Tracking dies because one person does it all

- **In their words**
  - "Another tracker? The problem isn't the app, it's getting Arjun to type anything." (B01)
  - "\"I can add Arjun's spends for him\" is what I actually needed to hear." (B01, after answers)
  - "Looks clean. But I quit Money Manager in two weeks. Why will this be different?" (B50)
  - "Sarita carries the burden." (B36, persona note)
- **Who feels it:** planners whose partner never filled the shared sheet (B01, B36), Excel keepers short of time (B11), a wife whose husband never opens the budgeting app (B18), app quitters (B50).
- **How often:** 5 of 50.
- **Solved today: Partly.** Every member can add from their own phone, or one person can add for everyone and tap who paid; the others see it without entering anything. Adding is one screen: amount, category, save, with today's date, the last payment mode and the current member already filled in. (facts.md › Entries.) Not solved: no reminders or nudges to keep the habit; manual entry still takes effort.
- **Ad angle:** "You don't need him to type. You add it; he sees it."

## 11. Need totals over a year (medical, tax, retirement, legal)

- **In their words**
  - "The 12-month average is exactly what I need for retirement." (B21, after answers)
  - "Can I see how much Papa's medicines cost in a year?" (B14)
  - "Can I see medical expenses separately for the year, for tax?" (B02)
  - "Can this be proof of expenses for court? That's what I need." (B40)
- **Who feels it:** soon-to-retire couples (B21), families with elders' medical costs (B02, B14), a single mother needing records for court (B40).
- **How often:** 4 of 50.
- **Solved today: Partly.** The Report shows the last 12 months as bars with an average line, and any month's categories. (facts.md › Report.) Not solved: no yearly total per category, no export, PDF or print, no change history; the seller told B40 not to rely on it as a legal record. Only advertise the 12-month view and monthly average.

## 12. Who owes whom (flatmates, joint kitchens)

- **In their words**
  - "This is for families. We just need to know who owes whom — does it settle up like Splitwise?" (B03)
  - "We split 60-40. Does it handle that?" (B20)
  - "Six only, no sections per family, no settling, no Punjabi. Thank you, no." (B08, after answers)
- **Who feels it:** flatmates and live-in couples who split (B03, B20), joint families with a common kitchen (B08), a couple paying back grandparents (B46).
- **How often:** 4 of 50.
- **Solved today: No.** Sen pools money; it doesn't split or settle. (facts.md › Limitations.) **Do not advertise.**

## 13. Income isn't monthly (weekly wages, seasons, harvest)

- **In their words**
  - "Monthly? I get paid every week. And my phone has no space." (B12)
  - "Our money comes at harvest. What is this monthly remaining?" (B42)
  - "No offline. In monsoon that's the end." (B22, after answers)
- **Who feels it:** a gig worker paid weekly (B12), a seasonal hotel and stall family (B22), a farming family (B42).
- **How often:** 3 of 50.
- **Solved today: No.** Months are calendar months; there's no weekly or seasonal view. **Do not advertise.**

---

## Pains we must NOT advertise as solved

Sen does **not** do any of these today. An ad must not claim, show or hint at them. "Raised" = families who asked or objected; "dealbreaker" = families who listed it as a final dealbreaker.

| Gap | Raised | Dealbreaker | Example ids | What is true today |
|-----|-------:|------------:|-------------|--------------------|
| **Language** other than English (Hindi, Tamil, Telugu, Marathi, Bengali, Malayalam, Kannada, Urdu, Gujarati, Punjabi, Odia...) | 24 | 19 | B02, B10, B15, B28, B32, B49 | English only; no plan decided. Don't run non-English ads. |
| **Auto-import** (SMS, UPI, bank, card, Account Aggregator, statement or Excel import) | 12 | 6 | B01, B10, B11, B13, B17, B25 | Every spend is typed by hand. Don't say "automatic", "tracks itself", "no typing". |
| **Export / download** (Excel, Sheets, CSV, PDF, print, backup) | 9 | 9 | B01, B11, B26, B36, B40 | No export of any kind. Don't say "share a report with your CA". |
| **Private entries** / privacy between members / a summary-only view | 10 | 9 | B03, B06, B10, B24, B35, B47 | Everyone in the household sees and can edit every entry. Don't say "private" or "only you see". |
| **Budgets per category / alerts** | 5 | 2 | B01, B16, B18, B41, B50 | Only the overall Home bar (amber at 40% left, red at 20%). Don't say "budget for eating out" or "get alerts". |
| **Recurring entries** (rent, maid, tuition) | 4 | 1 | B07, B14, B21, B32 | Each month's rent or salary is typed again. |
| **Reminders / notifications / weekly summaries** | 5 | 3 | B05, B18, B27, B30, B50 | None. Nothing is sent; you see changes when you open the app. Don't say "get notified". |
| **Offline** saving | 4 | 3 | B02, B12, B22, B39 | Needs internet to save. Don't say "works anywhere" without "with internet". |
| **More than 6 members** | 3 | 3 | B08, B15, B34 | Max 6 members. Don't target large joint families. |
| **Settle-up / splits / who owes whom** | 4 | 4 | B03, B08, B20, B46 | Pooling only. Don't compare with Splitwise or say "split". |
| **Pricing** | 14 | 5 | B05, B12, B19, B28, B32 | Undecided. No "free", "free forever", trial length or price in any ad. |

Also not solved, so also off-limits: roles for staff or caretakers (B06, B25, B38), edit or delete history (B07, B24, B40), deleting a household's data (B20, B24, B48), a published company name, privacy policy or data-region statement (B02, B13, B23, B34, B48), voice entry (B06, B33), large text (B14, B21), helpline (B27, B37), multiple households per phone (B11, B31), income and business tracking (B45), loans, EMIs and chits as balances (B19, B44), goal targets on wallets (B09, B26, B43), per-card tracking (B16, B38), other currencies (B06, B11), home-screen widget (B33, B36), app-store apps (B09). Don't use security words ("bank-grade", "secure", "encrypted") either: there is no published policy to back them (B48: "A 6-digit code and no login? Anyone who guesses it sees my household spending. No.").

---

## Segments with the strongest fit

Ranked by final verdicts and price willing. Target ads at these.

### 1. Earner living away (NRI, Gulf, another city)
- **Families:** B06, B11, B18, B49 (strongest); adult children away B21, B35, B37, B39, B44 (weaker: parents or siblings may resent being watched).
- **Verdicts:** B49 buy; B06, B11, B18 try free; prices ₹599–₹1,500.
- **Pains that matter:** 1 (can't see home), 9 (the person at home has to explain), 3 (where it went), 4 (elders can't type).
- **What they still want:** weekly summary without opening the app (B18), voice for elders (B06), export for the CA (B11), Malayalam (B49).

### 2. Homemaker running the house on money handed over
- **Families:** B07, B28, B49 (strongest); B04, B15 (blocked by language and shop cash).
- **Verdicts:** B07 buy, B49 buy, B28 try free.
- **Pains that matter:** 9 (explain every rupee), 3 (where it went), 5 (what's left), 2 (cash).
- **What they still want:** recurring maid and rent (B07), Hindi or Urdu (B28), a plain "cash given to me" button (B04).

### 3. Two earners pooling for the house
- **Families:** B36 (strongest), B01, B09, B14, B16, B26.
- **Verdicts:** B36 buy; the rest try free; prices ₹299–₹699.
- **Pains that matter:** 6 (who put in what), 10 (one person does it all), 3 (where it went), 2 (cash, B26).
- **What they still want:** Excel or Sheets export (B01, B26, B36), category budgets (B16), goal targets (B09, B26).

### 4. Tight budget, money runs out before the month
- **Families:** B05, B28, B32 (try free); B04, B12, B19, B44 (blocked: language, price, weekly income).
- **Verdicts:** try free for the English-comfortable; no or not now for the rest.
- **Pains that matter:** 5 (what's left), 2 (cash), 9 (explain).
- **What they still want:** a fixed low price now (B05 ₹199, B28 ₹199, B32 ₹149), Hindi, reminders for fees.

### 5. Saving for an event or goal
- **Families:** B09, B16, B21, B26, B43 (try free); B30 (not now: Telugu, notifications).
- **Pains that matter:** 7 (festivals and goals), 5 (what's left), 6 (who put in what).
- **What they still want:** a target and progress bar on a wallet (B09, B26, B43).

### Weak fit (don't target)
Flatmates and live-in couples who split (B03, B20); joint families over 6 people (B08, B34); business households (B31, B45); automation and spreadsheet power users (B13, B17, B41); privacy-first households (B48); elderly couples happy with a notebook who don't want to be watched (B02, B27, B37); non-English speakers (until languages ship).

---

## Appendix: coding table

Pain codes: 1 AWAY · 2 CASH · 3 WHERE · 4 NOTYPE · 5 LEFT · 6 FAIR · 7 SAVE · 8 MIX · 9 EXPLAIN · 10 ONE · 11 YEAR · 12 SPLIT · 13 IRREG · 0 no real pain.

| Id | Pains | Final verdict | Need | Price/yr |
|----|-------|---------------|------|---------:|
| B01 | 3, 10 | try free | medium | 499 |
| B02 | 0, 11 | no | none | 0 |
| B03 | 12 | no | low | 0 |
| B04 | 2, 4, 5, 8 | not now | medium | 0 |
| B05 | 5 | try free | medium | 199 |
| B06 | 1, 2, 3, 4, 9 | try free | high | 1500 |
| B07 | 3, 9 | buy | high | 599 |
| B08 | 6, 12 | no | medium | 0 |
| B09 | 6, 7 | try free | medium | 299 |
| B10 | 2, 4 | not now | low | 0 |
| B11 | 1, 9, 10 | try free | high | 999 |
| B12 | 2, 5, 13 | not now | high | 0 |
| B13 | 0 | no | none | 0 |
| B14 | 4, 6, 11 | try free | medium | 299 |
| B15 | 2, 3, 4, 8 | not now | medium | 0 |
| B16 | 3, 7 | try free | medium | 499 |
| B17 | 0 | no | none | 0 |
| B18 | 1, 9, 10 | try free | medium | 599 |
| B19 | 4, 5 | no | medium | 0 |
| B20 | 12 | no | low | 0 |
| B21 | 1, 7, 11 | try free | medium | 399 |
| B22 | 8, 13 | no | low | 0 |
| B23 | 0, 2 | not now | low | 0 |
| B24 | 2, 5 | no | medium | 0 |
| B25 | 2, 3 | no | low | 0 |
| B26 | 2, 7 | try free | medium | 399 |
| B27 | 1, 4 | no | low | 0 |
| B28 | 2, 5, 9 | try free | high | 199 |
| B29 | 6 | no | low | 0 |
| B30 | 7 | not now | medium | 0 |
| B31 | 8 | no | low | 0 |
| B32 | 5 | try free | high | 149 |
| B33 | 0 | no | low | 0 |
| B34 | 3 | no | low | 0 |
| B35 | 1 | no | low | 0 |
| B36 | 6, 10 | buy | high | 699 |
| B37 | 1, 4 | no | none | 0 |
| B38 | 8 | try free | medium | 499 |
| B39 | 1 | not now | low | 0 |
| B40 | 11 | not now | medium | 0 |
| B41 | 0 | no | low | 0 |
| B42 | 8, 13 | no | low | 0 |
| B43 | 7 | try free | medium | 499 |
| B44 | 1, 5 | not now | medium | 0 |
| B45 | 8 | no | medium | 0 |
| B46 | 4, 6, 12 | try free | medium | 599 |
| B47 | 6 | not now | medium | 0 |
| B48 | 0 | no | none | 0 |
| B49 | 1, 3, 9 | buy | high | 999 |
| B50 | 3, 7, 10 | try free | medium | 299 |
