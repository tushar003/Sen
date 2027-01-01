# Sen ads v1

Ten ad concepts, each aimed at one pain and one segment from the pain-point bank: [../research/buyer-interviews/pain-points.md](../research/buyer-interviews/pain-points.md). Read the honesty rules in [../research/buyer-interviews/README.md](../research/buyer-interviews/README.md) before changing or running any of them.

- Made 2027-01-01. Nothing has been published.
- The gallery (HTML, built from real app screenshots, cropped only) and the PNG renders are in the session scratch folder `ux-review/ads/` (`index.html`, `img/`, `png/`). That folder is temporary; copy it somewhere durable if you want to keep the visuals.
- "Status: ready" means every claim is backed by the committed app (repo HEAD `33b4699`) and the screenshot shows nothing that exists only in the scratch copy. Whether HEAD is deployed right now was not checked; check it before running anything.
- The buyer ids are simulated personas. They inspired the copy and are never quoted or shown in an ad.
- The CTA says "Create your household" because the site URL isn't set yet. Add the real URL before running any ad.

| Id | Format | Segment | Pain | Headline | Status |
|----|--------|---------|------|----------|--------|
| A01 | Feed 1080×1080 | Earner living away | 1 | Working in Dubai? See home's month. | ready |
| A02 | Story 1080×1920 | Homemaker given money | 9 | No more "where did the money go?" | ready |
| A03 | Feed 1080×1080 | Cash-heavy homes | 2 | Cash at home, finally counted. | ready |
| A04 | WhatsApp status 1080×1920 | Tight budget | 5 | Know what's left before the 20th. | ready |
| A05 | Feed 1080×1080 | Multigenerational home | 4 | Dadi paid? Tap Dadi. | ready |
| A06 | Story 1080×1920 | Saving for an event | 7 | Diwali money, kept aside. Not spent. | ready |
| A07 | Feed 1080×1080 | Two-earner pool | 6 | I put in 30. You put in 40. | ready |
| A08 | WhatsApp forward 1080×1350 | Planner doing it alone | 10 | One code. The whole family, one picture. | ready |
| A09 | Story 1080×1920 | Busy couple who quit trackers | 10 | ₹450. Groceries. Save. Listo! | **needs fixes shipped first** |
| A10 | YouTube 6 s bumper 1920×1080 | Any family | 3 | Where did it all go? | ready |

---

## A01 · Working in Dubai? See home's month.

- **Format:** Instagram/Facebook feed, 1080×1080 (`png/A01.png`)
- **Target segment:** earner living away (Gulf, NRI) with family in India
- **Pain:** [1. Earning or living away, can't see home's spending](../research/buyer-interviews/pain-points.md#1-earning-or-living-away-cant-see-homes-spending). Inspired by B11 (Dubai), B49 (Saudi), B18 (Singapore), B06 (Dallas).
- **Headline (6 words):** Working in Dubai? See home's month.
- **Body (24 words):** The family adds spends on their phones in Kochi. You see the same entries on yours, from anywhere with internet. No phone number needed.
- **CTA:** Create your household
- **Visual:** a "Dubai ↔ Kochi" tag, and the real History screen (December 2026, entries showing who paid: "Dadi · Bank", "Sunita · UPI", "Rakesh · Card") in a phone frame bleeding off the right edge.
- **Why it's honest:** every phone that joins with the household code sees the same entries; no phone number of any country is used; it refreshes on open and every 30 seconds. The copy says "with internet" and doesn't say "real-time" or "instantly".
- **Status:** ready

## A02 · No more "where did the money go?"

- **Format:** Stories / Reels cover, 1080×1920 (`png/A02.png`)
- **Target segment:** homemaker running the house on money handed over
- **Pain:** [9. The one running the house has to explain every rupee](../research/buyer-interviews/pain-points.md#9-the-one-running-the-house-has-to-explain-every-rupee). Inspired by B07, B28, B49, B18.
- **Headline (7 words):** No more "where did the money go?"
- **Body (21 words):** You add the spends. He opens Sen on his own phone and sees the month by category. No screenshots, no explaining.
- **CTA:** Create your household
- **Visual:** the real Report screen (month labels, then January's spending as a pie by category) in a phone frame bleeding off the bottom.
- **Why it's honest:** the earner joins with the code and sees the Report pie on their own phone. It claims no proof, audit trail or privacy: anyone can edit entries and there's no change history.
- **Note:** "He" matches this segment's personas. Make a version that says "They open Sen on their own phone" for broader audiences.
- **Status:** ready

## A03 · Cash at home, finally counted.

- **Format:** feed, 1080×1080 (`png/A03.png`)
- **Target segment:** cash-heavy homes, and families who keep a spreadsheet that never catches cash
- **Pain:** [2. Cash spending is invisible](../research/buyer-interviews/pain-points.md#2-cash-spending-is-invisible). Inspired by B26, B15, B10, B28.
- **Headline (5 words):** Cash at home, finally counted.
- **Body (24 words):** Record the ATM withdrawal once. Every cash spend (milk, vegetables, auto) comes out of the Cash wallet, so you know what should be left.
- **CTA:** Create your household
- **Visual:** the real Home quick buttons with "ATM withdrawal" ringed, and a drawn tally labelled "Illustration" (ATM +₹2,000, milk −₹60, vegetables −₹240, Cash ₹1,700).
- **Why it's honest:** an ATM withdrawal moves Household → Cash and isn't spending; cash expenses always come out of the Cash wallet. "What should be left" because Sen can't count the drawer. It doesn't say "each person's cash": there is one shared Cash wallet.
- **Don't aim it at** families whose cash comes from a shop till (B04, B15): for them it's a workaround today.
- **Status:** ready

## A04 · Know what's left before the 20th.

- **Format:** WhatsApp status, 1080×1920 (`png/A04.png`)
- **Target segment:** tight-budget salaried family whose money runs out before month-end
- **Pain:** [5. Money runs out before the month does](../research/buyer-interviews/pain-points.md#5-money-runs-out-before-the-month-does). Inspired by B32, B05, B28.
- **Headline (6 words):** Know what's left before the 20th.
- **Body (17 words):** Add the month's money once. Sen shows what's left, turning amber, then red, as it runs low.
- **CTA:** Create your household
- **Visual:** a drawn calendar tile "20", the real Home card "Remaining this month ₹35,700.00 · 97% left · 30 days to go", and a green/amber/red key ("amber at 40% · red at 20%").
- **Why it's honest:** Home's Remaining bar turns amber at 40% left and red at 20% (`AMBER_AT`/`RED_AT` in the committed code). "Add the month's money once" stands for the Contribute entry it depends on. It doesn't claim alerts or messages.
- **Status:** ready

## A05 · Dadi paid? Tap Dadi.

- **Format:** feed, 1080×1080 (`png/A05.png`)
- **Target segment:** multigenerational home where elders pay for things but don't use the app
- **Pain:** [4. Elders or the main spender can't or won't type](../research/buyer-interviews/pain-points.md#4-elders-or-the-main-spender-cant-or-wont-type). Inspired by B14, B46, B15, B19.
- **Headline (4 words):** Dadi paid? Tap Dadi.
- **Body (22 words):** Anyone at home can add a spend and pick who paid. Dadi doesn't need a phone, an account or to type anything.
- **CTA:** Create your household
- **Visual:** the real New entry screen (payment mode, From, "Paid by: Sunita · Rakesh · Dadi") with Dadi ringed.
- **Why it's honest:** "Paid by" lists every member, joined or not; members who never joined on a phone can still be chosen. It doesn't claim voice, large text or other languages.
- **Status:** ready

## A06 · Diwali money, kept aside. Not spent.

- **Format:** Stories / Reels cover, 1080×1920 (`png/A06.png`)
- **Target segment:** families saving for a festival, a wedding, a trip or a goal
- **Pain:** [7. Festivals, weddings and big goals blow the budget](../research/buyer-interviews/pain-points.md#7-festivals-weddings-and-big-goals-blow-the-budget). Inspired by B30, B09, B16, B43, B21.
- **Headline (6 words):** Diwali money, kept aside. Not spent.
- **Body (22 words):** Make a wallet for Diwali, a wedding or a trip. Moving money there isn't counted as spending, so the month stays honest.
- **CTA:** Create your household
- **Visual:** "Diwali · Wedding gifts · Goa trip" tags, and the real Move screen (₹15,000 Household → Goa trip) with its note "Not counted as spending." ringed.
- **Why it's honest:** set-aside wallets exist (up to 10 open); a move is never counted as spending, and the app's own note says so. It doesn't claim goal targets or progress bars.
- **Status:** ready

## A07 · I put in 30. You put in 40.

- **Format:** feed, 1080×1080 (`png/A07.png`)
- **Target segment:** two earners pooling money for the house
- **Pain:** [6. Who put in what, and is it fair?](../research/buyer-interviews/pain-points.md#6-who-put-in-what-and-is-it-fair) Inspired by B36, B09, B47.
- **Headline (8 words):** I put in 30. You put in 40.
- **Body (21 words):** Each of you adds what you give the house. Sen shows who contributed and who paid for what, in plain numbers.
- **CTA:** Create your household
- **Visual:** drawn tiles labelled "Illustration": "Sunita contributed ₹30,000", "Rakesh contributed ₹40,000" (the app's demo names, not personas).
- **Why it's honest:** each member records a Contribute; the month's statement lists contributions per person and the Report shows spending per person. It avoids "split", "settle" and "who owes whom", which Sen doesn't do.
- **Next step:** swap the drawn tiles for a real statement screenshot with two contributors when demo data has one (today's demo statement shows only Sunita).
- **Status:** ready

## A08 · One code. The whole family, one picture.

- **Format:** WhatsApp forward image, 1080×1350 (`png/A08.png`)
- **Target segment:** the planner whose partner never filled the shared sheet
- **Pain:** [10. Tracking dies because one person does it all](../research/buyer-interviews/pain-points.md#10-tracking-dies-because-one-person-does-it-all). Inspired by B01, B36, B18.
- **Headline (7 words):** One code. The whole family, one picture.
- **Body (21 words):** Create a household, share the 6-digit code, and each person joins on their own phone. No sign-up, no passwords, no OTP.
- **CTA:** Create your household · fine print "Opens in your phone's browser"
- **Visual:** two real screens: "Sharma Family is ready" with code 275 996 and **Copy code** (the committed build, without the WhatsApp button), then "Who are you in Sharma Family?".
- **Why it's honest:** joining is by the 6-digit code alone, with no sign-up, phone number or OTP. "Share" doesn't promise a WhatsApp button; Copy code works today. It makes no security claim.
- **Once "Share on WhatsApp" ships:** make a variant with that screen (`buyers/screens/02-household-code.jpg`); it would be "needs fixes shipped first" until then.
- **Status:** ready

## A09 · ₹450. Groceries. Save. Listo!

- **Format:** Stories / Reels cover, 1080×1920 (`png/A09.png`)
- **Target segment:** busy couple who quit trackers before because typing felt like homework
- **Pain:** [10. Tracking dies because one person does it all](../research/buyer-interviews/pain-points.md#10-tracking-dies-because-one-person-does-it-all) (habit and effort). Inspired by B50, B01, B49 ("add in bulk at night").
- **Headline (4 words):** ₹450. Groceries. Save. Listo!
- **Body (21 words):** Today's date, who paid and how you paid are already filled in. Add the day's spends at night, in one go.
- **CTA:** Create your household
- **Visual:** the New entry screen (₹450, Groceries) from the polished scratch build, with the green "Listo!" tick redrawn beside it from `SavedTick.tsx`.
- **Why it's honest:** the defaults (today, last payment mode, current member) and past-dated entries exist in the committed app. **The "Listo!" tick does not**: the committed app shows a "Saved in X s" toast. The add-form screenshot also has the scratch build's styling.
- **Status:** **needs fixes shipped first** (Listo tick, form styling)

## A10 · YouTube 6-second bumper

- **Format:** YouTube bumper, 1920×1080, 6 s, three key frames (`png/A10-1.png`, `A10-2.png`, `A10-3.png`)
- **Target segment:** any family where more than one person spends
- **Pain:** [3. Nobody can say where the month's money went](../research/buyer-interviews/pain-points.md#3-nobody-can-say-where-the-months-money-went). Inspired by B07, B16, B50, B06.
- **Headline (5 words):** Where did it all go?
- **Body / voice-over (21 words):** Month end. Where did it all go? Sen: every rupee your household spends, in one place. On every phone at home.
- **CTA:** Create a household. Share the code.
- **Script:**

  | Time | Picture | Voice-over / sound |
  |------|---------|--------------------|
  | 0.0–2.0 s | Off-white card: small "31st of the month…", big "Where did it all go?" Sen mark bottom right. | "Month end. Where did it all go?" (light, not anxious) |
  | 2.0–4.5 s | "Every rupee your household spends, in one place." + "By category, by person, on every phone at home." Real Report screen (pie) slides up from the bottom right. | "Sen: every rupee your household spends, in one place. On every phone at home." |
  | 4.5–6.0 s | Green card: Sen logo, "Create a household. Share the code." "Opens in your phone's browser." | Soft chime; no extra words. |

- **Why it's honest:** the line is the app's own welcome text; the Report shows category and per-person spending; every joined phone sees the same. No price, no store badge, no "automatic". English voice-over only.
- **Status:** ready

---

## Rejected angles (and why)

- "Tracks your spending automatically" / "No typing": Sen is manual entry only.
- "Free for 3 months" / "Free forever": price is undecided.
- "Private" / "Secure" / "Bank-grade": everyone in the household sees everything, and there's no published privacy policy or security statement.
- "Budget for eating out" / "Get alerts when you overspend": no category budgets, no alerts.
- "Works offline, even in the village": it needs internet to save.
- "Hindi mein bhi" or any regional-language ad: the app is English only.
- "Split with flatmates" / Splitwise comparisons: no splits or settle-up.
- Any "8 in 10 families..." line from the interviews: they're simulated personas, not research.
