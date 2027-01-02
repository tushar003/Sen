# Sen as a "household financial assistant": the PM's honest view

Written 2027-01-02. Sources:
- `entry-ideas.md` (the problem-solver's 18 capture ideas, cited below as §3.x).
- `docs/research/buyer-interviews/`.
- `CLAUDE.md`.
- Sen v2 as live at https://sen-vrrr.netlify.app: a PWA, English only, no service worker, no phone numbers stored.

The 50 buyers are **AI personas**. Their ids show which kind of family an idea serves, not proof that the demand exists.

## 1. Verdict

**I agree with the three-layer rule, and I'd keep it as a design law:** deterministic where the data is structured, AI only to *understand* unstructured input, and light UX for everything else. It matches what the entry analysis found on its own: amounts must never come from a model (§2: "amounts are the one thing that must never be guessed"), a deterministic parser should cover most lines, and AI is a labelled fallback that never outputs a number.

**What's right**
- Treating capture as several channels rather than one magic box. Indian household money really does leave by UPI, card, bank and cash, each leaving a different trace or none.
- "Intervene only when necessary" names the real enemy: effort. Tracking dies when one person does it all (pain #10; B01 said "Adding Zepto orders once a day is a chore"; B50 quit in two weeks).

**What's risky**
1. **The best structured channels in India are exactly the ones a PWA can't reach.**
   - Reading SMS automatically needs a native Android app. Google Play restricts SMS permissions to default SMS apps, so in practice it is off the table (this is my understanding of Play policy; verify it).
   - UPI app notifications need a native Android notification listener.
   - Account Aggregator needs a regulated route (§3.17).
   - On today's stack, "collects from multiple channels" means *the user brings the data in* (paste, share, forward). The assistant promise can easily run ahead of the platform.
2. **"Intervene only when necessary" is dangerous in a *shared* ledger.** The whole product promise is that the earner abroad stops asking questions (pain #9; B49, B18, B06). One auto-added wrong amount or a double count breaks that. For Sen, "necessary" must mean *"nothing reaches the family's shared month without a person's yes, but that yes costs one tap"*. It must not mean "the AI decided it was fine".
3. **Duplicates become the normal case, not an edge case.**
   - The wife types "₹450 sabzi", and the husband's bank alert for the same UPI spend arrives too.
   - An ATM SMS duplicates "Got cash".
   - A card bill payment duplicates the card swipes (B16 already asked about this).
   - CLAUDE.md puts duplicate detection out of scope. Any second channel makes it mandatory.
4. **Who paid.** A channel tells you whose account paid, not who the spend was *for*: a husband's card paying for the household is different from his own shirt.
5. **Privacy inside the family comes back.** We removed Personal/Household, and v2 says "Sen has no private entries". That was fine while people typed only what they chose to share. Once Sen reads someone's *own* bank messages, every personal spend would land in front of the whole family. Privacy was raised by 10 personas and was a dealbreaker for 9 (B10, B24, B35, B47 and others). Auto-capture without a private step would multiply that objection.
6. **It isn't the top blocker for Sen's core families.**
   - Lack of automatic import was raised by 12 and was a dealbreaker for 6. Language was raised by 24 and was a dealbreaker for 19.
   - The families who most want automation (B01, B13, B16, B25) are mostly high-volume card users that the research rated a weak fit.
   - The core segments (away earner, homemaker running the house, tight budget) are heavy on cash and UPI, and many prefer Hindi.
   - Automation helps them mostly by cutting the homemaker's typing, not by replacing it.

**What I'd change**
- Restate the vision as: *"Sen collects what it can, prepares everything else, and asks one person one tap to confirm; nothing enters the family's month unconfirmed except rules the family set itself."*
- Add a **private review inbox**: what Sen captures from *my* channels is visible only to me until I approve it into the household.
- Keep cash as light UX (Got cash, cash count §3.15), because no channel will ever see it.

## 2. Channel map (India, Sen's stack and team)

| Channel | Structured data? | Layer | What it needs | Value by segment |
|---|---|---|---|---|
| Typing, quick-add chips, quick line | No, but short and predictable | **Light UX + deterministic parser** (§3.1, 3.3) | Nothing new | High for all; the homemaker and night batchers most (B49, B14) |
| Voice | No | Keyboard mic → text → **the same parser**; AI only as an opt-in fallback that labels | Nothing (the keyboard's own mic, §3.4) | Elders, homemaker (B06's father, B46, B33) |
| Paste or share a bank/UPI SMS | **Semi**: regex per bank | **Deterministic** | Android share target via the manifest (§3.10; iPhone can only paste); a scope ruling on "SMS capture" | Two-earner pool and UPI homemakers (B01, B16, B11) |
| Auto-read SMS | Semi | Deterministic | A native Android app and Play's SMS permission, in practice unavailable | **Not doing** |
| Bank email alerts (forwarded) | **Semi** | **Deterministic** | An inbound-email vendor, a migration, per-bank parsers (§3.12) | Card-heavy couples, earner away (B01, B11, B25) |
| UPI app notifications | Semi | Deterministic | A native Android notification listener; Play review | High for UPI homes; a big build |
| Receipt photo | No | **AI vision**, reading the total only, then confirm | An LLM vendor, a privacy disclosure, cost (§3.11) | Low: most household spending has no receipt; B06's WhatsApp photos are the exception |
| WhatsApp | A *channel*, not data | Its text goes through the parser; voice notes need speech-to-text | The Meta business API, storing phone numbers, a speech-to-text vendor (§3.13) | Elders (B06, B46, B27); the summary back to the earner abroad (B18) |
| Account Aggregator | **Yes, fully structured** | **Deterministic** | A regulated route (becoming a Financial Information User, or partnering with a technical service provider), a registered company, fees (§3.17) | High-volume couples (B01, B13, B25); not the core segments |
| Cash | **None, anywhere** | **Light UX**: Got cash, Money in as cash, cash count (§3.15) | Nothing (a cash count needs a founder OK) | Homemaker, tight budget, cash homes (B04, B12, B15, B26) |

## 3. "Intervene only when necessary": the rule set

**Invariants (never broken)**
1. Amounts and dates come only from deterministic sources: typed digits, the same parser used in the form, or a parsed bank message. AI may *label* (category, payer, kind) but never produce or change a number.
2. Anything from a personal channel (my SMS, email, bank) is private to me until I approve it.
3. Nothing is deleted or edited automatically. An auto-added item can always be undone in one tap.
4. Every captured item records its source ("from HDFC alert", "quick line", "cash count").

**One "To review" inbox across every channel**
- Each person has their own inbox, with one-tap Add / Change / Not household / Ignore. It holds the month's fixed bills due, parsed lines, shared SMS and forwarded alerts.

**Auto-add (shown afterwards in "Added for you this week", undoable)** only when *all* of these hold:
- A rule the family set itself: a fixed bill confirmed in 2 earlier months, or a payee the owner marked "always add as household, category X".
- The kind is an expense, with the same mode as before.
- The amount is within the rule's range and under a household threshold (default ₹2,000).
- It is not a possible duplicate.

**Ask** when any of these is true:
- The payee is new.
- The kind is not clearly an expense: ATM, a transfer to a person, money in, a card bill payment, a refund.
- It could be a duplicate: same amount, date within 2 days, any source. The default answer is "same as the one I typed"; tapping it links the two instead of adding.
- The amount is over the threshold, or more than 3× that category's usual amount.
- The date is ambiguous ("kal" means both yesterday and tomorrow).
- AI supplied the label.
- It came from someone else's channel: they approve it, you never do.

**Always manual:** cash spends (or the cash count). Who paid defaults to the channel's owner and can be changed.

**Health target:** the inbox costs at most about 2 minutes a day. If more than about 10 items a week go unreviewed, the assistant is failing and should ask less.

## 4. Scope and strategy consequences

**CLAUDE.md out-of-scope items it overturns**
- SMS capture (at least user-pasted SMS).
- Statement import (email alerts).
- **Duplicate detection (becomes mandatory)**.
- Reminders (an evening recap or digest).
- Later, Account Aggregator.
- It also partly reverses the Personal/Household removal, through the private inbox.

**What must exist first**
- The published About/privacy page. Today Sen Inc is named but the contact is still a placeholder.
- In-app "delete our data" (deferred to v2.1).
- A sub-processor disclosure before any AI call.
- A pending-items table (a migration).
- Duplicate matching.
- For Phase 3, a native Android companion and a registered entity.

**Does it change who Sen is for?** It shouldn't. The evidence supports Sen as *the shared month for the person who runs the house and the earner who asks* (B07, B28, B49, B36 are the buyers or near-buyers). Channels are how Sen cuts that person's typing. If Sen chases automation-first users (B13, B25), it competes with bank apps and finance apps on their own ground, with a PWA.

## 5. Phased roadmap

**Phase 1: no new vendor, no package (uses the problem-solver's top 3)**
- Build:
  - The "To review" inbox in the app.
  - Quick-add chips and learned categories (#1), and the Add shortcut (§3.14).
  - The fixed-bills card and the evening recap (#2), both feeding the inbox.
  - The deterministic quick line, keyboard-mic voice and batch entry (#3).
  - Duplicate warnings.
  - Cash count.
  - Paste-SMS, if the founder allows it.
- Run alongside Hindi strings, because language is still the largest dealbreaker.
- **Gate, with 5 real families for 4 weeks:**
  - Capture rate ≥ 85% by ₹, against a hand audit of bank history plus cash.
  - Median repeat entry ≤ 5 s.
  - **No saved entry with a wrong amount.**
  - At least 4 of 5 families still entering in week 4.

**Phase 2: one channel vendor, privacy first**
- Before it starts: publish the privacy page, the contact and in-app delete.
- Build:
  - The Android share target.
  - Bank email forwarding into the private inbox.
  - An opt-in, labels-only Haiku fallback, only if Phase 1 logs show at least ~15% of lines unreadable.
  - A weekly digest for the earner abroad.
- **Gate:**
  - ≥ 60% of card/UPI spends arrive through a channel for the families who turn it on.
  - Review time ≤ 2 minutes a day.
  - ≥ 95% of duplicates caught.
  - No privacy complaint.

**Phase 3: platform bets**
- Options: a native Android companion (notification listener), a WhatsApp bot for elders, and/or Account Aggregator through a technical service provider.
- **Gate to start:** paying households, a registered Sen Inc, and evidence that the paying segment wants it.

## 6. Decisions for the founder

1. Adopt the rule that nothing enters the shared month unconfirmed, except rules the family set?
2. Adopt the **private-until-approved inbox** for personal channels, partly reversing the Personal/Household removal?
3. Is pasting or sharing an SMS allowed, as a user-initiated action rather than "SMS capture"?
4. Bring duplicate detection into scope now?
5. May spending text go to an AI provider (opt-in, labels only, member names masked), and with what monthly cap per household?
6. In principle: an inbound-email vendor (Phase 2)? WhatsApp or Account Aggregator (Phase 3)?
7. Are Android-only features acceptable?
8. Hindi before, or alongside, Phase 1?
