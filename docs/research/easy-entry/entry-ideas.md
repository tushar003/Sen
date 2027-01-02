# Making entries easy in Sen: problem breakdown, the NL + LLM idea, and alternatives

Prepared 2027-01-02. Read-only study: nothing in the repo was changed.

**Sources read:** `CLAUDE.md`; `src/domain/types.ts`, `entryDraft.ts`, `validate.ts`; `src/screens/EntryForm.tsx`; `public/manifest.webmanifest`; `docs/research/buyer-interviews/pain-points.md`, `raw/buyers-round1.json`, `raw/buyers-round2.json`.

**Caveat on evidence:** the 50 buyer interviews are **simulated AI personas**, not real users. Buyer ids (B01…B50) below show which persona type an idea serves. They don't prove demand. Every idea below should be tested with real families before it counts as validated.

**What Sen already does for entry today** (from `EntryForm.tsx`): one screen with the amount first and autofocused, a decimal keypad, **Today / Yesterday / Pick date** chips, the last payment mode and "me" as payer by default, "Paid by" for any member (including members who never joined), a "save and start the next one" path that keeps date, payer and wallets, and `/add?again=<id>` (copy an entry, dated today) from the edit screen. The ideas below build on these rather than replace them.

---

## 1. Problem breakdown

### Two separate problems

| | **A. Remembering** (the spend never reaches Sen) | **B. Entering** (it reaches Sen, but it's effort) |
|---|---|---|
| What fails | The spend is forgotten: small UPI payments, cash to the auto/sabzi-wala, spends by someone who doesn't use Sen, anything not entered at the moment. | Entry takes too long, too many taps, needs English, needs a smartphone, or has to be done in bulk at night from memory. |
| Symptom | Totals are silently low. "Remaining this month" looks better than it is, and trust in the app erodes. | Tracking stops after 2 weeks (B50: "I quit Money Manager in two weeks"). The one person who enters burns out (pain #10). |
| Root cause | No trigger at the moment of spending. Sen sends nothing (no reminders by design), and there is no import. | Each entry is its own form. Voice, language and batch entry are missing. |
| Cure looks like | **Triggers and recall aids**: recap prompts, fixed-bill lists, reconciliation ("count your cash"), pulling data from where it already exists (SMS, bank alerts). | **Fewer seconds and taps per entry**: prefilled guesses, one-tap repeats, multi-item lines, voice, someone else entering. |

The two problems need different fixes. An LLM parser is mostly a fix for **B** and does almost nothing for **A**: a spend that's been forgotten can't be typed in any language. Several of the strongest ideas below target A.

### Who suffers most

| Segment | Buyer ids | Main problem | Evidence (persona quotes) |
|---|---|---|---|
| **High-volume UPI/card couples**: 60–200 small transactions a month | B01, B16, B25, B13 | A and B | B01: "we do 60+ small UPI/card transactions a month… If I forget to add something for a week, does the whole thing become useless?"; B25: "Who will type 200 transactions a month?"; "If it's not automatic, we won't do it." |
| **The planner who enters for everyone** | B01 (Priya), B36 (Sarita), B18 (Divya), B14 (Pooja), B49 (Usha) | B (volume), then A (other people's spends) | B01: "The problem isn't the app, it's getting Arjun to type anything"; "Adding Zepto orders once a day is a chore." |
| **Night batchers** | B49, B01, B28, B14 (weekly diary) | A (recall the day), B (many in a row) | B49: "Can I add in bulk at night, not every time?"; B28: "If I forget to add, can I add yesterday's?" |
| **Elders and people who won't type** | B06's father, B46, B27, B14, B21, B19, B10, B37 | B (typing, English, small screen) | B06: "I can't type on this small screen. Can I just send a voice note?"; B46: "Do I have to type? I'll just tell you."; B27: "Can I just tap big icons, no typing?" |
| **Exhausted professionals** | B33, B11 | A | B33: "I won't remember to add anything after a 14-hour shift… Say 'four-fifty groceries' and done." |
| **Cash-heavy homes** | B04, B12, B15, B24, B26 (Amma's cash), B10, B23 | A (cash leaves no trace at all) | B04/B15: cash comes from the shop till; B26: cash never reaches the sheet. |
| **Non-English speakers** (Hindi, Hinglish, regional) | 24 raised language, 19 dealbreakers (B02, B10, B15, B28, B32, B49…) | B (the UI and words are English) | B49's Usha: "Numbers and taps I can do; Arjun can read the words." |

### What "easy" has to mean (targets to test against)

| Dimension | Target | Why |
|---|---|---|
| Seconds per entry | **≤ 5 s** for a repeat spend and **≤ 10 s** for a new one (CLAUDE.md already says "under 10 seconds"), measured from tapping the home-screen icon. | The persona that quits (B50) quits over friction. |
| Taps | **2–3** for a repeat spend (chip → Save) and ≤ 5 for a new one. | Usha-type users manage "numbers and taps" but not words. |
| Typing | **Numbers only** on the common path. Words are optional (note, quick line). | Elders, Hindi speakers and tired users. |
| Language | Must accept **Hinglish and romanised Hindi** on any free-text path ("sabzi", "doodh", "kaamwali", "auto", "kal"), and number words ("dedh sau", "dhai hazaar", "5k"). | Language is the #1 gap in the research. |
| When | Both **at the moment** (10 s at the shop counter) and **in a batch** (night or weekly, 10–30 entries in a row with backdating). | Two different behaviours, both common. |
| Who | The person entering is often **not the person who spent**. Payer selection must be one tap. | Pain #10: the planner enters for the household. |
| Errors | A wrong total is worse than a missing one. **Nothing enters the ledger without the user seeing it.** | Trust is the product: "he'll stop asking me" (B28, B07). |

---

## 2. The natural-language + LLM idea, evaluated

**The idea:** the user types or says "450 sabzi, 120 auto, paid 2000 to maid cash", and an LLM later turns it into entries.

### Where it fails

| Failure | Example | Why it's hard | Severity |
|---|---|---|---|
| Ambiguous person or kind | "500 to Ramesh" | Ramesh could be a household member (a **Move** or money given), the plumber (an **expense**, House help or Misc), or a loan. The LLM has to guess. | High: it changes the kind, which changes totals and wallet balances. |
| Money in vs spending | "got 5000 from Rajeev", "5000 Rajeev" | Without "got" it reads as a spend. "Rajeev ne 5000 bheje" is money in. | High: a contribution booked as spending breaks "Remaining this month". |
| ATM vs spend | "ATM 3000", "nikala 3000" | This is a Move (Household → Cash), not spending. A Move needs enough balance (`availableToMove`), so validation can reject it. | High |
| Hinglish and misspellings | "sabji/sabzi/subzi", "dudh/doodh", "kamwali/bai/maid", "petrol dala" | There are many spellings, and regional words (Tamil "kaai", Bengali "bajar"). LLMs handle these reasonably well; a dictionary needs to keep learning. | Medium |
| Number words and formats | "dedh sau" (150), "dhai hazaar" (2500), "sava do sau" (225), "5k", "1.5k", "2 lakh", "4 50" (dictation splitting 450) | Hallucination risk: the model may "correct" 4 50 into 450 or 4 and 50. Fractional Hindi number words are well-defined but rarely seen in training data. | **Critical**: amounts are the one thing that must never be guessed. |
| Several items in one line | "450 sabzi 120 auto 60 chai" | Which amount goes with which word? Usually the nearest word, but "sabzi 450 auto 120" reverses the order. Mixed orders in one line are ambiguous. | Medium |
| Split payment | "2000 grocery, 1500 UPI rest cash" | This is two entries with different modes and wallets, and "rest" needs arithmetic. | Medium |
| Dates | "kal" | In Hindi **kal means both yesterday and tomorrow**. "Parso" means both the day before yesterday and the day after tomorrow. Future dates are rejected, so past is the safe reading, but "kal school fees dena hai" is a to-do, not a spend. "Last Sunday" needs IST date logic. | Medium |
| Who paid | "papa ne 300 diye", "I paid", nothing said | Default to me? Only if the message names nobody. Names need matching against members: nicknames ("Papa", "Mummy-ji", "Dadi") vs stored names. | Medium |
| Category | "Amazon 1200" | Could be Shopping, Clothes or Groceries. A merchant doesn't determine the category. | Low (easy to fix on the confirmation card) |
| Made-up fields | The model invents a payment mode or note the user never said. | Sen has defaults (`lastMode`), so the model should leave fields empty rather than fill them. | Medium |
| Deferred "later" processing | "LLM processes it later" | If parsing happens later, nobody is there to confirm it. A wrong parse flows straight into totals, or a queue of unconfirmed items builds up that nobody reviews. **Processing later is the most fragile part of the idea.** | High |

### Cost per entry (approximate)

Prices are from the `claude-api` skill's cached model table (2026-11-03): Haiku 5.5 $0.10 / $0.50 per million input/output tokens, Sonnet 5.5 $2 / $10, Opus 5.5 $4 / $20. Check the live pricing page before budgeting. ₹85 per $ is approximate.

Assumptions for one parse call: a system prompt with rules, the household's categories and members, and ~10 examples comes to **~2,000 input tokens** (cacheable; the household part changes rarely). The user's line is ~50 tokens. The output is JSON for 1–3 entries, **~200–300 tokens**, plus some thinking tokens at low effort (these models think adaptively; assume ~300 more output tokens at `low` effort).

| Model | Cost per call (uncached) | ≈ ₹ per call | 45 fallback calls a month | 150 calls a month (LLM for everything) |
|---|---|---|---|---|
| Haiku 5.5 | 2,000 × $0.10/M + 600 × $0.50/M ≈ **$0.0005** | ≈ ₹0.04 | ≈ ₹2 | ≈ ₹6 |
| Sonnet 5.5 | 2,000 × $2/M + 600 × $10/M ≈ **$0.010** | ≈ ₹0.85 | ≈ ₹38 | ≈ ₹130 |
| Opus 5.5 | 2,000 × $4/M + 600 × $20/M ≈ **$0.020** | ≈ ₹1.70 | ≈ ₹77 | ≈ ₹255 |

For comparison, the personas' price willingness is ₹149–₹999 a year, about ₹12–₹83 a month. **Only Haiku-class pricing fits the budget segment** (B05, B28, B32). With Sonnet or Opus on every entry, the LLM bill could exceed the subscription. Prompt caching cuts the input cost by about 90% after the first call in a 5-minute window, but batch users at night benefit more than one-off users. Receipt photos (vision) cost more: an image is roughly 1,000–1,600 input tokens (approximate).

### Latency

The path is phone → Netlify Function → Claude API → back. Expect about **1–3 s for Haiku and 2–6 s for Sonnet/Opus** with thinking (approximate, not measured). That's acceptable if the user sees a "reading…" state followed by a confirmation card. It's not acceptable at the counter if it replaces a 5-second tap flow. Netlify synchronous functions have a default timeout of ~10 s (approximate, from memory; check the Netlify docs), so a slow model or a retry can fail.

### Privacy

- This would send household spending text, including names of family members and the maid, amounts and dates, to a **third-party model provider**. Today the data goes only to Netlify and Netlify Database.
- Sen has **no published company name, privacy policy or data-region statement** (the research notes this gap for B02, B13, B23, B34, B48). Adding a sub-processor makes a privacy page mandatory before launch, not optional.
- API data is not used for training by default under Anthropic's commercial terms, and retention is limited (approximate, from memory; the founder should read the current commercial terms and data-retention page). Strip member names before sending: replace them with `M1`, `M2` tokens and map them back on the server.
- Privacy-first personas (B48, B02, B23) would see "AI reads your spending" as a reason to leave. It should be **opt-in per household** and never the only way to enter.

### Offline

There's no offline mode today (by decision). An LLM path needs the network *and* an external API to be up. A deterministic parser runs in the browser and works as far as the form itself does. If Sen ever goes offline (ask first), only the deterministic path would still work.

### Trust risk

One wrong amount (₹4,500 instead of ₹450) found at month end does more damage than 20 entries saved. The earner abroad (B49, B06, B18) uses Sen to *stop asking questions*. A total that the person at home has to explain ("the app got it wrong") defeats the product's core promise (pain #9). **Any parser has to be designed so that it can't put an amount into the ledger that the user didn't see and confirm.**

### How to make it close to foolproof

1. **Deterministic parser first, in the browser** (`src/domain/quickParse.ts`, pure TS, Jest-tested like `money.ts`):
   - A tokenizer for amounts: digits, "450.50", "4,500", "5k", "1.5k", "2 lakh", and Hindi fractional number words (sava, dedh, dhai, paune + sau/hazaar/lakh). The output is integer paise using the same rules as `parsePaise`.
   - Splitting into items on commas, "aur", "and", "+", newlines, and the pattern of an amount next to a word.
   - Keyword dictionaries: category ("sabzi/sabji/doodh/kirana/dmart" → Groceries, "auto/ola/uber/metro/petrol" → Transport, "bai/maid/kaamwali/cook/driver" → House help, "bijli/light bill/recharge/wifi" → Utilities, "swiggy/zomato" → Eating out…), mode ("cash/nakad/UPI/GPay/PhonePe/card"), kind ("ATM/nikala" → Move to Cash; "got/mila/diye (by X)/bheje" → money in), date ("aaj", "kal" → yesterday, "parso" → 2 days ago, "Sunday"), and member names plus nicknames.
   - It is free, instant, private and unit-testable, and it covers the large majority of short lines (hypothesis: 70–85% of lines; measure it).
2. **Learn from the family's own entries.** The household's past notes → category mapping ("Ramu" → House help, "Nature's Basket" → Groceries) becomes a second dictionary, computed from `state.entries` in the browser. Every correction on the confirmation card improves it. No server change is needed if it's derived from notes, though a stored alias table would make it sturdier (server work).
3. **Always show a confirmation card.** Each parsed item is a row: amount · category chip · payer · mode · date, with anything uncertain **highlighted amber**. One "Save all" button, and each field can be tapped to change. Nothing saves silently, and there is no "process later".
4. **Confidence flags.** An item is flagged if: the category came from a guess rather than a dictionary hit, there are two candidate amounts, the kind is anything other than expense, the amount is over 3× this household's median for that category, a date word was ambiguous, or a name matched both a member and a keyword. Flagged items start unticked or amber.
5. **Never touch amounts the user didn't type.** Amounts come **only** from the deterministic tokenizer. If an LLM is used, it gets the numbered amount spans ("[A1]=450, [A2]=120") and may only *label* them (category, kind, payer, date). It can never output a number. The server rejects any output whose amounts don't equal the tokenized set. An invented amount is then impossible by construction.
6. **LLM only as a fallback, opt-in and labelled.** It's used for the lines the deterministic parser flags as low-confidence, or when the user taps "Help me read this". Use Haiku 5.5 at low effort with structured output, with names replaced by tokens, a per-household monthly call cap, and a fallback to "fill the form yourself". Every result still goes through `validateEntry` on the server, so the phone and server still agree.
7. **Evaluate it with a test set.** Keep a file of 200 real (anonymised) lines with the expected entries. The parser and any prompt change must pass it. This fits the project's existing acceptance-fixture habit.

### Verdict on the NL + LLM idea

**Build it in a different form: a "quick line" box with a deterministic, in-browser parser, a mandatory confirmation card and keyboard-mic voice. Don't build the LLM part yet.** Only consider an opt-in Haiku fallback that labels spans and never produces amounts, once real usage logs show a meaningful share of lines the dictionary can't read. As originally stated ("LLM processes it later"), the idea is not foolproof: deferred, unconfirmed parsing risks wrong totals, adds cost, latency and a privacy disclosure, and solves only the entering problem, not the remembering one. It ranks **#3 in the deterministic form and about #8 as an LLM feature.**

---

## 3. Ideas (17), covering remembering and entering

Legend: **Solves**: R = remembering, E = entering. **Effort**: S ≈ days, M ≈ 1–2 weeks, L = weeks or a new vendor. "Scope" means the idea needs an exception to `CLAUDE.md` or a founder decision. Platform notes marked *(approx.)* come from memory or partly checked sources (see Sources).

### 3.1 Quick-add chips from the family's frequent entries
- **How:** the top of the Add screen (or Home) shows 4–8 chips learned from this household's history, e.g. "🥬 Sabzi ₹450 · Cash", "🛺 Auto ₹120", "🥛 Doodh ₹64 · UPI", ranked by frequency, recency and time of day/weekday. One tap fills the form (category, mode, payer, typical amount, note). The amount is selected so it can be changed, then Save.
- **Solves:** E (big), R (a little: the chips remind you what you usually buy).
- **Helps:** everyone, especially the planner (B01, B36, B14), night batchers (B49) and elders' proxies (B46). Repeat daily spends are most of the volume.
- **Effort:** S. It's a pure function in `src/domain/` over `state.entries` plus chip UI. It generalises the existing `again=<id>`.
- **Needs:** nothing new: no package, no server, no service worker.
- **Risks:** a stale default amount gets saved unchanged (mitigate by selecting the amount so typing replaces it, and flagging the amount when it's more than 2× typical). Chips could feel cluttered (cap at 6).
- **iPhone / Android PWA:** works on both.

### 3.2 Smart category from the note (learned keywords)
- **How:** typing "sabzi" or "Ramu" in the note (or starting with the note) pre-selects the category and mode the family used last time for that word, and the amount box suggests the usual amount.
- **Solves:** E. **Helps:** everyone who types notes; those who use Hinglish words.
- **Effort:** S. **Needs:** nothing (client-side, from history). A starter Hinglish dictionary ships in code.
- **Risks:** a wrong pre-selection goes unnoticed (show it as an obvious "guessed" chip). **Platforms:** both.

### 3.3 Quick line: multi-item text with a deterministic parser and confirmation card (the NL idea, done safely)
- **How:** one text box, "450 sabzi, 120 auto, 2000 bai cash". The parser in the browser produces a card with 3 rows, uncertain fields in amber, "Save all". It supports aaj/kal/parso, member names and nicknames, ATM and money-in keywords, and Hindi number words. Saving reuses `draftToEntry` for each row.
- **Solves:** E (especially batch entry at night). R only indirectly (a faster batch encourages a nightly catch-up).
- **Helps:** night batchers (B49, B01, B28), diary transcribers (B14 Pooja, B21), professionals (B33 "four-fifty groceries and done").
- **Effort:** M (parser plus tests plus card UI). **Needs:** no package, no server change (each row posts as a normal entry; a batch endpoint is optional).
- **Risks:** parse errors, which the card and amber flags contain. A learning curve if the box replaces the form, so it should sit beside the form, not replace it.
- **Platforms:** both.

### 3.4 Voice through the keyboard mic (zero-code voice)
- **How:** the quick-line box is a plain text field, so the phone keyboard's own **mic key** (Gboard on Android supports Hindi, Hinglish and many Indian languages; iOS dictation supports Hindi and English (India), *approx.*) turns speech into text, and the parser takes it from there. Show a hint: "Tap 🎤 on your keyboard and say: four fifty sabzi, one twenty auto".
- **Solves:** E. **Helps:** elders and non-typists (B06's father, B46, B27), tired users (B33), people more comfortable in Hindi (the text arrives romanised or in Devanagari, so the parser needs Devanagari keywords too).
- **Effort:** S on top of 3.3 (hint plus Devanagari digits and words in the dictionary).
- **Needs:** nothing. Speech is handled on the device or by the OS vendor, not by Sen.
- **Risks:** dictation writes "4 50" or "four fifty" (the parser must handle both). Dictated Devanagari numbers "४५०" need normalising.
- **Platforms:** both, in any browser or PWA mode, because the keyboard does the work.

### 3.5 In-app mic button (Web Speech API)
- **How:** a 🎤 button calls `SpeechRecognition` with `lang = 'en-IN'` or `'hi-IN'` and sends the transcript to the quick-line parser.
- **Solves:** E. **Helps:** same as 3.4, with one fewer step.
- **Effort:** M (permissions, error states, per-browser quirks). **Needs:** nothing new, but the audio is sent to Google's or Apple's recognition servers by default (MDN), so it's a privacy disclosure of its own.
- **Risks:** caniuse lists support as **partial** on Safari iOS (14.5+), partial in Chrome, and off in Firefox. Installed iOS home-screen apps have had reliability problems with it *(approx.)*. Mixed Hinglish is hit and miss.
- **Platforms:** partial on both, and the weakest option. **Prefer 3.4; add this only if 3.4 turns out to be undiscoverable.**

### 3.6 "Last month's fixed bills" card (recurring without automation)
- **How:** from the 1st of the month, Home shows "Fixed bills from last month: Rent ₹18,000 · Bai ₹3,000 · Tuition ₹2,500 · Wifi ₹799". Each has **Add** (copied, dated today) and **Skip**. They're detected from last month's entries in Rent / House help / School fees / Utilities / Gym, or from entries the user marks "monthly". There's no scheduler, and nothing is created without a tap.
- **Solves:** R (these are the big, predictable bills that are easy to forget to log) and E.
- **Helps:** B07 ("typing maid salary every month is silly"), B14, B21, B32 ("tuition added automatically"), plus anyone whose rent and maid payments make up most of the month.
- **Effort:** S (derived in the client). M if "mark as monthly" is stored (a new column or table, so a migration).
- **Needs:** nothing for the derived version. A DB migration for the stored version. Recurring entries are not on the v1 out-of-scope list, but CLAUDE.md says "ask before building anything not covered", so it needs the founder's OK.
- **Risks:** double entry if someone already added it this month (hide a bill once a matching entry exists this month). **Platforms:** both.

### 3.7 Evening recap: "Anything else today?"
- **How:** when Sen is opened after ~7 pm IST (or from a Home card), it shows: "Today: 3 entries · ₹1,240. Anything else? [+ Add] [That's all for today ✓]". It lists the times of day with no entries ("Nothing since 11 am"), and also "Yesterday had no entries: add or mark as no-spend". It's in-app only, with no push.
- **Solves:** R. It's the only in-app trigger that asks the user to recall.
- **Helps:** B49 ("Remind me every night"), B50, B33, B28, the night batchers.
- **Effort:** S (client only). Storing "That's all ✓" per member per day needs a small server table (M), or can live in localStorage per device (S).
- **Needs:** nothing in the in-app version. A real **push reminder** needs a service worker, Web Push, a server-side scheduler and VAPID keys. Push works on Android and on iOS 16.4+ **only for installed PWAs** *(approx.)*. "Reminders" are **explicitly out of scope for v1**, and a service worker needs the founder's OK.
- **Risks:** without push, it only helps people who open the app anyway. **Platforms:** the in-app version works on both.

### 3.8 Batch mode for the evening or the weekly diary
- **How:** an "Add several" screen with a shared date (default Today, or Yesterday), one row per entry (amount keypad + category chip + payer chip), Enter to move to the next row, and one Save. It's the grid version of 3.3 for people who'd rather tap than type words.
- **Solves:** E (batch). **Helps:** B14 (Pooja types Mummy-ji's diary weekly), B49, B21, B01.
- **Effort:** S–M (the existing "save and start the next one" is a partial version). **Needs:** nothing. An optional batch API endpoint makes it one round trip (server work). **Risks:** losing a half-typed batch on refresh (keep the draft in localStorage). **Platforms:** both.

### 3.9 Paste a bank or UPI SMS, or a notification
- **How:** the user copies a bank or UPI message ("Rs.450.00 debited from a/c XX1234 on 02-01-27 to VPA sabziwala@okaxis, UPI Ref 12345…") and taps **Paste** in Sen. A regex parser pulls out the amount, date, payee and mode, then maps the payee to a category through the family's learned aliases and shows a confirmation card. It can handle several pasted messages at once.
- **Solves:** E (no retyping), and some R (the SMS inbox is a record of what was spent).
- **Helps:** UPI/card-heavy users (B01, B16, B25, B11's card spends, B38).
- **Effort:** M. Each bank's format differs (HDFC, SBI, ICICI, Axis, Kotak, plus GPay/PhonePe/Paytm). It needs a test corpus. Clipboard reading needs a tap and permission, which is fine.
- **Needs:** no package. **Scope:** CLAUDE.md puts "SMS capture" out of v1. Pasting is user-initiated, so arguably not "capture", but the **founder should decide** explicitly. No SMS permission and no Play Store app are involved.
- **Risks:** duplicates if the same spend is entered twice (duplicate detection is also out of scope; a simple "looks like an entry you already have" warning might be allowed). Sensitive text (account digits): store only parsed fields, never the raw SMS.
- **Platforms:** both (paste works everywhere). Copying from the SMS app is easy on Android and awkward on iOS.

### 3.10 PWA Web Share Target: share into Sen
- **How:** add `share_target` to the manifest. From the Messages app, a UPI app's "Share receipt", or a bank app, tap Share → Sen. Text goes into the quick-line or paste parser. An image (a UPI success screenshot) needs OCR or vision.
- **Solves:** E, and some R (share right after paying). **Helps:** the same as 3.9, with less friction on Android.
- **Effort:** text only: S–M on top of 3.9. Images: L (needs Tesseract.js (a new package) or LLM vision (API, cost, privacy)).
- **Needs:** a manifest change. A text share can use GET and needs no service worker. A file/image share needs POST multipart, which a server can handle or a service worker intercepts (MDN recommends the service worker). The PWA must be **installed**.
- **Risks:** invisible to users who never installed the app. **Platforms:** Android Chrome, Edge and Samsung Internet yes *(approx.)*. **iOS Safari does not support share_target** *(approx.; MDN lists it as not Baseline)*, so it's Android only.

### 3.11 Receipt or screenshot photo → entries
- **How:** the camera button sends a photo to the server, which sends it to Claude vision and gets back the total (or line items), merchant and date. A confirmation card follows.
- **Solves:** E. **Helps:** B06 ("Vikram from Dallas off WhatsApp photos": a son entering from photos his parents send), shoppers with long DMart bills.
- **Effort:** L. **Needs:** an LLM API (a new package or raw fetch, and an API key on Netlify), the privacy disclosure, image upload limits, and cost (~1,500 input tokens per image, *approx.*).
- **Risks:** misread totals on thermal paper. Handwritten bills from a kirana are hard. Only the total should be trusted. Most Indian household spending has no receipt at all (UPI, cash to vendors).
- **Platforms:** both (file input with capture works everywhere).

### 3.12 Forward bank email alerts to a household address
- **How:** each household gets `abc123@in.sen.app`. The user sets a Gmail filter to forward transaction alerts. Sen parses them into an **"Inbox to confirm"** list, and the planner approves them weekly (B01's "simplest version": "let Priya just fix the category once a week").
- **Solves:** R (strongly: nothing to remember for card/netbanking spends) and E.
- **Helps:** B01, B16, B25, B13, B11, the card-heavy, automation-minded personas.
- **Effort:** L. It needs an inbound-email service (Netlify doesn't receive email; options include Postmark, SendGrid Inbound, Mailgun or Cloudflare Email Workers, a **new vendor**), forwarding verification, per-bank parsers, and a pending-items table.
- **Needs:** a new vendor and package, server work, a DB migration. **Scope:** it's auto-import, which sits next to the out-of-scope "statement import" and "SMS capture", so **founder decision**. Many banks send UPI alerts by SMS only, not email *(approx.)*.
- **Risks:** an address leak lets someone inject entries (spoofing), but the confirm step contains that. Forwarded emails contain sensitive bank data.
- **Platforms:** any (server side).

### 3.13 WhatsApp bot
- **How:** the household links a member's number. Texting "450 sabzi" to Sen's WhatsApp number gets back a confirmation ("Sabzi ₹450 · Groceries · cash · today ✓ / change"). Voice notes are transcribed.
- **Solves:** E (enter from the app people already live in), and R (a nightly "anything else today?" message, since a user-initiated session window allows replies).
- **Helps:** elders and non-app users (B06's father: "Can I just send a voice note?", B46, B19 via the son, B27), earners abroad (B18 wants a weekly WhatsApp summary).
- **Effort:** L. It needs the WhatsApp Business Platform (Meta Cloud API): business verification, a dedicated phone number, message templates, per-conversation pricing in India *(approx.)*, a webhook function, phone-number-to-member linking, and speech-to-text for voice notes (Claude doesn't transcribe audio *(approx.)*, so a separate STT vendor is needed).
- **Needs:** a new vendor, server work, storing phone numbers (today Sen stores no phone number, a selling point: "no number needed"), and a privacy policy. **Scope:** big.
- **Risks:** cost, Meta policy changes, losing "no phone number needed". **Platforms:** works on every phone that has WhatsApp, including basic Android phones with no PWA install.

### 3.14 Home-screen shortcut straight to Add
- **How:** (a) add manifest `shortcuts`: long-press the Sen icon → "Add spend", "Got cash (ATM)", "Money in"; (b) a setting "Open Sen on Add" (the app starts at `/add` when opened from the home screen); (c) the first launch of the day lands on Add with a quick-chip row.
- **Solves:** E (saves 1–2 taps and ~2 s on every entry). **Helps:** everyone, especially at the shop counter.
- **Effort:** S. **Needs:** a manifest edit only (routes like `/add?kind=atm` already exist).
- **Risks:** low. **Platforms:** manifest shortcuts work on Android Chrome; **not supported on iOS** *(approx.)*. Option (b) works on both.

### 3.15 Cash count ("envelope check") instead of logging every cash spend
- **How:** at any point, "Count your cash: how much is in hand now?" Sen compares the count with the Cash wallet balance and offers to book the difference as **one** cash expense ("Unlisted cash spends, 1–15 Jan, ₹1,380", category Misc or picked), or as money in if there's more cash than expected. Families log the big cash spends and let the count catch the small ones.
- **Solves:** R (completely, for small cash). The forgotten ₹20 chai is caught without being remembered.
- **Helps:** cash-heavy homes (B04, B12, B15, B24, B10), Amma's cash (B26), ledger-minded users (B23: "cash reconciliation"), B06's caretaker cash.
- **Effort:** S–M. It fits the existing model (an expense with mode cash from the Cash wallet, with a note). Optionally store a "counted" marker (a migration).
- **Needs:** a product decision: it adds a lump "unlisted" amount to categories, which blurs "where did the money go". CLAUDE.md is silent, so **founder OK**.
- **Risks:** the wallet tracks shared household cash, while people carry cash personally (there's one Cash wallet, not one per person), so counting means "everyone's cash". The same idea could work for a bank balance only if the Household wallet maps to one real bank account, which it often doesn't.
- **Platforms:** both.

### 3.16 Entering for elders ("Dadi's diary" mode)
- **How:** (a) a sticky "Entering for: Dadi" switch, so every following entry is paid by Dadi until it's switched off; (b) big category icons with numbers only; (c) a photo of the diary page as a reminder beside the batch grid (3.8). The image stays on the device, with no OCR.
- **Solves:** E for the proxy, R (the diary remains the elder's memory; Sen doesn't fight it).
- **Helps:** B14 ("Mummy-ji keeps the diary and I type it"), B46 ("Amma just tells me"), B21 (Sushma keeps her diary), B06, B19.
- **Effort:** S (a sticky payer) to M (a large-text mode). **Needs:** nothing new.
- **Risks:** low. Don't frame it as watching the parents (research warning). **Platforms:** both.

### 3.17 Account Aggregator (RBI AA framework)
- **How:** the user links bank accounts through a licensed AA (Finvu, OneMoney, Anumati and others) with a consent flow, and Sen fetches the transactions.
- **Solves:** R and E (it's the real "automatic").
- **Helps:** B01, B13, B25, B10 ("linked to Amit's bank"), B17.
- **Effort:** **L+**, and not realistic for a small team now. Sen would need to become a regulated **FIU** (Financial Information User) under a financial-sector regulator or partner with one, or go through a TSP (Setu, Perfios and others) with commercial contracts, per-fetch fees, a registered company, security audits and a published privacy policy. Consent artefacts have to be managed, and data storage and purpose limits are regulated. Then Sen needs categorisation and duplicate detection (also out of scope), and a way to handle the household wallet model (AA gives per-account data, while Sen pools) *(approx.; regulatory detail from memory)*.
- **Needs:** a company entity, a regulatory route, a vendor, server work. **Explicitly out of scope for v1.**
- **Platforms:** works via web redirect flows on both.

### Minor ideas considered (not ranked)
- **"No spend today" one-tap**: confirms a quiet day and closes the recap. It's part of 3.7.
- **Show who added this week on Home**: peer nudge for the partner who never types (B01's Arjun). Research warns elders may feel watched, so make it opt-in.
- **Hindi UI strings**: not an entry feature, but the #1 dealbreaker. Without it, voice in Hindi just produces Hindi text in an English app.

---

## 4. Ranked recommendation

| Rank | Idea | Solves | Effort | Why this rank |
|---|---|---|---|---|
| **1** | **3.1 Quick-add chips + 3.2 learned categories** (with 3.14 Add shortcut) | E (+R a little) | S | The biggest seconds-per-entry saving for the most entries, with no package, server or scope change. Repeat spends (sabzi, doodh, auto, bai) dominate daily volume. It also creates the learned dictionary that 3.3 needs. |
| **2** | **3.7 Evening recap + 3.6 last month's fixed bills** | **R** | S | The only ideas here that fight forgetting without a scope exception. Fixed bills are the biggest amounts, so missing one distorts the month most. Both are in-app with no push, so they respect the "no reminders" decision while preparing the ground for it. |
| **3** | **3.3 Quick line (deterministic) + 3.4 keyboard-mic voice + 3.8 batch** | E (batch, voice, elders) | M | This is the founder's NL idea made safe: instant, free, private, confirmed. It covers night batching, diary transcription and voice via the keyboard without Web Speech's gaps or an LLM bill. |
| 4 | 3.15 Cash count | R (cash) | S–M | High value for cash homes but changes what totals mean, so it needs a founder decision first. |
| 5 | 3.9 Paste SMS (+ 3.10 Share Target on Android) | E, R | M | A strong bridge towards automation for UPI-heavy users. Needs a scope ruling on "SMS". |
| 6 | 3.16 Entering-for-elders mode | E | S | Cheap; folds into 1 and 3. |
| 7 | 3.5 Web Speech mic | E | M | Only if keyboard mic proves undiscoverable. |
| **8** | **LLM fallback for quick line** (Haiku, labels only, opt-in) | E | M | Only after the quick line's logs show a real share of unreadable lines. Needs privacy, cost and API-key decisions. |
| 9 | 3.11 Receipt photo (LLM vision) | E | L | Most Indian household spending has no receipt, and it carries cost and privacy issues. |
| 10 | 3.12 Email forwarding | R, E | L | A new vendor plus auto-import scope. |
| 11 | 3.13 WhatsApp bot | E, R | L | Strong for elders and NRIs, but a big vendor and compliance project, and it loses "no phone number needed". |
| 12 | 3.17 Account Aggregator | R, E | L+ | Regulatory route, not a feature. |

**Suggested order:** 3.14 shortcut (an hour, same week) → **#1 chips** → **#2 recap + fixed bills** → **#3 quick line + keyboard voice + batch** → decide on 4/5 with the founder → LLM fallback only if the data says so.

### A small experiment for each top-3 pick

Since there are no real users yet, run these with the founder's own household plus 3–5 real families for 2 weeks each. CLAUDE.md doesn't provide analytics. Either use the usability-test script with a stopwatch, or ask before adding **local-only counters** (no telemetry leaves the phone; a "copy my stats" button).

| Idea | Experiment | Measure | Success looks like |
|---|---|---|---|
| **#1 Chips** | Week A without chips, week B with them (same families). Or, in a moderated test, time 10 scripted spends ("you just paid ₹450 for sabzi in cash") with and without chips. | Seconds from app open to saved; taps per entry; % of entries saved via a chip; % of chip entries whose amount was edited. | Median ≤ 5 s for repeat spends; ≥ 40% of entries via chips; amount edited on < 30% of chip entries (otherwise the default amounts are wrong). |
| **#2 Recap + fixed bills** | Families keep their usual method, with the recap card on for week 2 only. At the end of each week, compare Sen with the family's bank/UPI history and cash count (a hand audit). | **Capture rate** = spends in Sen ÷ spends in the audit (by count and ₹); recap shown vs acted on; fixed bills added within 3 days of month start. | Capture rate rises by ≥ 15 points; fixed bills ≥ 90% captured; "That's all ✓" tapped on ≥ 50% of evenings. |
| **#3 Quick line + voice** | Give night batchers (B49/B14-type) 20 real spends from their day (their diary or UPI history). Half are entered through the form, half through the quick line, with keyboard dictation encouraged. Also collect 200 anonymised real lines as the parser's test set. | Total batch time; % of lines parsed with no amber flag; % of amber fields the user had to change; **post-save edit rate** (errors that slipped past the card); % who used the mic. | Batch time ≤ 60% of the form's; ≥ 80% of lines clean; zero saved entries with a wrong amount. **The share of lines still unreadable decides whether the LLM fallback (rank 8) is worth building.** |

---

## 5. Open questions for the founder

1. **Privacy stance on LLMs:** may household spending text (amounts, names, notes) ever be sent to a model provider? If yes, opt-in per household or for everyone? Does it need a published privacy policy and named company first (the research says these are missing anyway)?
2. **Paid API budget:** what monthly LLM spend per household is acceptable, given the ₹149–₹999 a year price range? Is a Haiku-only cap OK, and who holds the API key and billing?
3. **New packages or vendors:** OK to add `@anthropic-ai/sdk` (or any LLM client)? An inbound-email vendor? Tesseract.js? The WhatsApp Business Platform? Each needs an explicit yes under "ask before adding any package".
4. **Scope exceptions:**
   - Is **pasting an SMS** (user-initiated) allowed, or does it count as the out-of-scope "SMS capture"?
   - Are **recurring / fixed-bill suggestions** OK (they aren't in CLAUDE.md, so "ask first")?
   - Is an **in-app evening recap** OK, given "reminders" are out of scope? Is a **push reminder** (service worker + Web Push) worth an exception later?
   - Is a **"possible duplicate" warning** OK when pasted or shared items could repeat a typed entry (duplicate detection is out of scope)?
5. **Accounting semantics:** may a **cash count** book one lump "unlisted cash" expense? And should chips be allowed to pre-fill an amount, or only the category?
6. **Measurement:** may Sen keep **local-only** entry-timing counters for experiments, or should tests rely on moderated sessions only?
7. **Language order:** voice and quick line work best with Hindi/Hinglish keywords. Should Hindi UI strings come before or alongside these entry features, given language is the #1 dealbreaker?
8. **Android-first features:** is it acceptable to ship something that works only on Android (Share Target, manifest shortcuts) when part of the target audience is on iPhone (NRIs, professionals)?

---

## Sources

Opened during this study:
- caniuse, Speech Recognition API: https://caniuse.com/speech-recognition (Safari iOS partial 14.5+, Chrome partial, Firefox off by default).
- MDN, `SpeechRecognition`: https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition ("Limited availability"; server-based recognition by default on some browsers unless `processLocally`).
- MDN, manifest `share_target`: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target (experimental, not Baseline; files need POST multipart; the app must be installed; a service worker is recommended but not required).
- caniuse, Web Share Target: https://caniuse.com/web-share-target (the page returned no support data).
- Claude model pricing: the `claude-api` skill's cached model table (dated 2026-11-03). Confirm on Anthropic's live pricing page before budgeting.

From memory, marked *(approx.)* in the text: per-browser support for share_target (Chromium on Android yes, iOS no), manifest `shortcuts` (not on iOS), Web Push on iOS (16.4+, installed PWAs only), iOS standalone Web Speech reliability, Gboard and iOS dictation languages, Netlify function timeout, Anthropic API data-use terms, WhatsApp Business pricing, AA/FIU regulatory details, image token counts, latency figures, the ₹/$ rate.
