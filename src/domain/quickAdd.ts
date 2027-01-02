import { daysBetween } from './dates';
import type { Category, Entry, Expense, Household, ISODate, Paise, PaymentMode } from './types';

/**
 * Quick add: suggestions built from the family's own repeat spends, and a
 * category guessed from the note. Pure and deterministic; no AI, no randomness.
 */

/** How far back suggestions look: today and the 89 days before it (IST dates). */
export const QUICK_ADD_WINDOW_DAYS = 90;
/** Spends in today and the 13 days before it count double. */
export const QUICK_ADD_RECENT_DAYS = 14;

/** Trim, lower-case and collapse spaces: "  Sabzi   Mandi " → "sabzi mandi". */
export function normaliseNote(note: string | undefined): string {
  return (note ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface QuickAddSuggestion {
  /** Stable key for the chip: category, mode and normalised note. */
  key: string;
  cat: string;
  mode: PaymentMode;
  /** The note as last written (original casing); '' when the group has no note. */
  note: string;
  /** The most frequent amount in the group; on a tie, the most recent of the tied amounts. */
  amount: Paise;
  /** How many times it was spent in the window. */
  count: number;
  /** The note, or the category's name when there is no note. */
  label: string;
}

/** Newest first: later date, then later createdAt, then id. */
const newerFirst = (a: Entry, b: Entry) =>
  a.date !== b.date ? (a.date < b.date ? 1 : -1) : b.createdAt - a.createdAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

const visibleCategoryIds = (h: Household) => new Set(h.categories.filter((c) => !c.hidden).map((c) => c.id));

/** The value seen most often; ties go to the one seen first in `newestFirst` order. */
function mostCommon<T>(newestFirst: readonly T[]): T {
  const counts = new Map<T, number>();
  for (const v of newestFirst) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = newestFirst[0];
  for (const v of newestFirst) if (counts.get(v)! > counts.get(best)!) best = v;
  return best;
}

/**
 * Up to `max` quick-add chips from this household's spends.
 *
 * Looks at expenses dated today or in the 89 days before it, in categories that
 * aren't hidden. Groups them by (category, normalised note, payment mode); an
 * empty note is its own group. Groups seen only once are skipped.
 *
 * Score = number of spends in the group + number of them in the last 14 days
 * (today and the 13 days before), i.e. a recent spend counts 2, an older one 1.
 * Sorted by score, then by the group's most recent spend, then by key.
 */
export function quickAddSuggestions(
  entries: readonly Entry[],
  household: Household,
  today: ISODate,
  max = 6,
): QuickAddSuggestion[] {
  const visible = visibleCategoryIds(household);
  const groups = new Map<string, Expense[]>();
  for (const e of entries) {
    if (e.kind !== 'expense' || !visible.has(e.cat)) continue;
    const age = daysBetween(e.date, today);
    if (age < 0 || age >= QUICK_ADD_WINDOW_DAYS) continue;
    const key = `${e.cat}|${e.mode}|${normaliseNote(e.note)}`;
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }

  const scored: { s: QuickAddSuggestion; score: number; latest: Expense }[] = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    list.sort(newerFirst);
    const latest = list[0];
    const recent = list.filter((e) => daysBetween(e.date, today) < QUICK_ADD_RECENT_DAYS).length;
    const note = latest.note?.trim() ?? '';
    const catName = household.categories.find((c) => c.id === latest.cat)?.name ?? '';
    scored.push({
      s: {
        key,
        cat: latest.cat,
        mode: latest.mode,
        note,
        amount: mostCommon(list.map((e) => e.amount)),
        count: list.length,
        label: note || catName,
      },
      score: list.length + recent,
      latest,
    });
  }

  scored.sort((a, b) => b.score - a.score || newerFirst(a.latest, b.latest) || (a.s.key < b.s.key ? -1 : 1));
  return scored.slice(0, Math.max(0, max)).map((x) => x.s);
}

// ---------- category from the note ----------

/** Built-in words → a default category's name. Only used when the family's own history has no match. */
export const NOTE_KEYWORDS: Readonly<Record<string, string>> = (() => {
  const groups: Record<string, string[]> = {
    Groceries: [
      'sabzi', 'sabji', 'subzi', 'subji', 'sabzee', 'vegetables', 'veggies', 'fruits', 'doodh', 'dudh', 'milk',
      'kirana', 'ration', 'atta', 'grocery', 'groceries', 'dmart', 'bigbasket', 'zepto', 'blinkit', 'instamart',
      'dal', 'chawal', 'rice', 'oil', 'paneer', 'eggs', 'anda', 'bread',
    ],
    Transport: ['auto', 'rickshaw', 'ola', 'uber', 'rapido', 'cab', 'taxi', 'metro', 'bus', 'petrol', 'diesel', 'fuel', 'parking', 'toll'],
    'House help': ['bai', 'maid', 'kaamwali', 'kamwali', 'cook', 'driver', 'cleaner', 'nanny', 'maali', 'mali'],
    Utilities: ['bijli', 'electricity', 'recharge', 'wifi', 'broadband', 'internet', 'gas', 'cylinder', 'dth'],
    'Eating out': ['swiggy', 'zomato', 'restaurant', 'cafe', 'chai', 'chaat', 'dinner', 'coffee', 'starbucks', 'ccd'],
    Rent: ['rent', 'kiraya'],
    'School fees': ['fees', 'fee', 'tuition'],
    Gym: ['gym'],
    Shopping: ['amazon', 'flipkart'],
  };
  const map: Record<string, string> = {};
  for (const [cat, words] of Object.entries(groups)) for (const w of words) map[w] = cat;
  return map;
})();

/** Words that don't say what the spend was: "for", "to", "paid"… */
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'for', 'to', 'of', 'at', 'in', 'on', 'and', 'from', 'with', 'by', 'my', 'our',
  'ke', 'ka', 'ki', 'ko', 'se', 'aur', 'wala', 'wali', 'paid', 'pay', 'bought', 'buy',
]);

/** The note's words that could say what it was: no stop words, no numbers, at least 3 letters. */
export function significantWords(normalised: string): string[] {
  return normalised
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
}

export interface NoteGuess {
  cat: string;
  /** The payment mode used most with this note; null when the guess came from the keyword list. */
  mode: PaymentMode | null;
  /** The word or note it was guessed from, for the hint: guessed from “sabzi”. */
  from: string;
  source: 'history' | 'keyword';
}

export function findVisibleByName(h: Household, name: string): Category | undefined {
  const key = name.toLowerCase();
  return h.categories.find((c) => !c.hidden && c.name.trim().toLowerCase() === key);
}

/**
 * Guess a spend's category (and payment mode) from its note. Never guesses an amount.
 *
 * 1. The family's own spends (visible categories only) whose note is the same
 *    normalised note; failing that, whose first significant word is the same as
 *    the note's. The most used category wins, then the mode most used with it;
 *    ties go to the most recent.
 * 2. Otherwise, the first word of the note in NOTE_KEYWORDS, if that default
 *    category exists by name in this household and isn't hidden. No mode.
 * 3. Otherwise null.
 */
export function guessFromNote(entries: readonly Entry[], household: Household, note: string): NoteGuess | null {
  const whole = normaliseNote(note);
  const words = significantWords(whole);
  if (words.length === 0) return null;

  const visible = visibleCategoryIds(household);
  const past = entries
    .filter((e): e is Expense => e.kind === 'expense' && visible.has(e.cat) && normaliseNote(e.note) !== '')
    .sort(newerFirst);

  const sameNote = past.filter((e) => normaliseNote(e.note) === whole);
  const first = words[0];
  const matches = sameNote.length > 0 ? sameNote : past.filter((e) => significantWords(normaliseNote(e.note))[0] === first);
  if (matches.length > 0) {
    const cat = mostCommon(matches.map((e) => e.cat));
    const mode = mostCommon(matches.filter((e) => e.cat === cat).map((e) => e.mode));
    return { cat, mode, from: sameNote.length > 0 ? whole : first, source: 'history' };
  }

  for (const w of words) {
    const name = NOTE_KEYWORDS[w];
    if (!name) continue;
    const c = findVisibleByName(household, name);
    if (c) return { cat: c.id, mode: null, from: w, source: 'keyword' };
  }
  return null;
}
