# Buyer interviews (simulated): the pain-point bank

**Read this before writing any ad, post, landing page or promotion for Sen.** Every marketing claim should trace back to a pain in [pain-points.md](pain-points.md) and to a feature that exists in the shipped app.

## What this is

On 2027-01-01, AI agents simulated 50 Indian households ("buyers") hearing a pitch for Sen. **These are AI-played personas, not real users.** Nothing here is a customer quote, a survey result or market data. Treat it as a structured brainstorm about who might need Sen and what they would ask, to be checked later against real families.

Method, in five lines:

1. A "buyer" agent with no knowledge of Sen invented 50 varied households (city and village, rich and tight, NRI, joint, single parent, elderly, flatmates) and wrote each family's pain, first reaction, questions and objections (`raw/buyers-round1.json`).
2. A "seller" agent pitched Sen to every family using [raw/pitch.md](raw/pitch.md) and answered every question honestly from a fact sheet of what the app does and does not do, marking each answer yes / workaround / no / undecided (`raw/seller-answers.json`).
3. The buyer agent reacted to those answers and gave a final verdict, dealbreakers, what would change their mind, a price they'd pay and the simplest version they'd want (`raw/buyers-round2.json`).
4. A third agent coded every family's pains by hand into the themes in [pain-points.md](pain-points.md) and counted them (the per-family coding table is at the end of that file, so the counts can be checked).
5. Each pain was checked against the shipped app (repo HEAD `33b4699`, branch `feature/wallets`) to say whether Sen solves it today.

Headline result: of 50 families, **3 would buy, 16 would try it free, 10 said not now, 21 said no.** The yeses cluster in a few segments (see "Segments with the strongest fit" in pain-points.md). The most common reason for "no" was English-only (a dealbreaker for 19 families), then privacy between family members and no export (9 each).

## Files

- [pain-points.md](pain-points.md): the main reference. Pains ranked by how many families felt them, with quotes, who feels them, whether Sen solves them today, and an ad angle. Also the list of pains ads must **not** claim to solve, and the segments with the strongest fit.
- `raw/buyers-round1.json`: 50 personas, pains, questions, objections, first verdict.
- `raw/seller-answers.json`: the seller's answer to every question, with status.
- `raw/buyers-round2.json`: reactions, final verdicts, dealbreakers, would-change-mind-if, price willing, simplest version.
- `raw/pitch.md`: the pitch the seller used. Note it mentions the "Listo!" save tick, which is not in the shipped app yet.
- Ads built from this bank: [../../marketing/ads-v1.md](../../marketing/ads-v1.md).

## How to use it for ads

1. Pick **one pain** from pain-points.md that is marked **Solved today: yes** (or **partly**, and then claim only the part that is solved).
2. Pick **one segment** that feels it (the ids tell you which families).
3. Read the family quotes for the words real people might use, and write the headline in the family's language, not ours. Quotes inspire copy; they are never shown as reviews.
4. Back the claim with the named feature. If you can't point to the feature in the shipped app, drop the claim.
5. Check the ad against "Pains we must NOT advertise as solved" and the honesty rules below.
6. Record the ad in `docs/marketing/` with its pain link, the buyer ids that inspired it, the backing feature and its status.

When the app changes (a feature ships or is removed), update the "Solved today" lines in pain-points.md first, then re-check live ads.

## Honesty rules for every ad

- **Only claim what Sen does in the shipped app.** If a creative relies on something that exists only in the scratch copy (the "Listo!" save tick, "Share on WhatsApp" for the household code, the neutral "Spent this month" first-use card, light-only theme), label it **"needs fixes shipped first"** and don't run it until they ship.
- **No invented testimonials presented as real.** Persona quotes may inspire copy, but must never appear as customer reviews, star ratings, or words attributed to real (or real-seeming) people. No "– Priya, Bengaluru".
- **No fake stats.** No "10,000 families", "saves ₹5,000 a month", "India's #1", "most trusted", or any number we can't prove. The 50 interviews are simulated and must never be quoted as research ("8 in 10 families...").
- **No price claims.** The price is undecided: no "free", "free forever", "₹99/year" or "3 months free" until it's decided.
- **No app-store badges or "download from Play Store".** Sen is a web app you open in the phone's browser and can add to the home screen (PWA). It isn't in the Play Store or App Store.
- **English only.** No ads in Hindi or other languages: the app itself is English only, so an ad in another language would mislead. (Indian English names such as Dadi or Diwali are fine.)
- **Don't hide the limits a buyer would care about** when the ad invites the question: Sen is typed by hand (no SMS or bank reading), needs the internet to save, is English only, and everyone in the household sees every entry.
- **Don't show alarming or odd demo data** (for example the negative Cash balance in some demo screenshots) and don't doctor screenshots; crop instead.
- Don't copy code paths or internal notes from the fact sheet into ad copy.
