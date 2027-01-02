import { findVisibleByName, guessFromNote, normaliseNote, significantWords } from './quickAdd';
import type { Category, Entry, Household } from './types';

/**
 * A category for each spend Sen proposes. No AI: the family's own past entries
 * first, then the built-in words. Anything that isn't a sure match is marked
 * guessed, so the card shows it in amber.
 */

/**
 * Categories Sen may offer to create with "＋ Make a “X” category". Sen never
 * creates one without that tap. Rename one here and in WEAK_KEYWORDS.
 */
export const SUGGESTED_CATEGORIES = ['Donations', 'Travel', 'Health'] as const;
export type SuggestedCategory = (typeof SUGGESTED_CATEGORIES)[number];

interface WeakHint {
  /** A default category's name, used when it exists and isn't hidden. */
  cat?: string;
  /** A category Sen can offer to make; until then the spend goes to Misc. */
  suggest?: SuggestedCategory;
}

/** Words that point to a category but not surely ("tickets" could be a film or a train). Always "guessed". */
export const WEAK_KEYWORDS: Readonly<Record<string, WeakHint>> = (() => {
  const map: Record<string, WeakHint> = {};
  const add = (words: string[], hint: WeakHint) => words.forEach((w) => (map[w] = hint));
  add(['tickets', 'ticket'], { cat: 'Transport' });
  add(['chap', 'chaap'], { cat: 'Eating out' });
  add(['mandir', 'temple', 'gurudwara', 'church', 'prasad', 'daan', 'donation'], { suggest: 'Donations' });
  add(['visa', 'vfs', 'flight', 'hotel'], { suggest: 'Travel' });
  add(['doctor', 'medicine', 'pharmacy', 'chemist'], { suggest: 'Health' });
  return map;
})();

export interface RowCategory {
  cat: string;
  /** Not a sure match: shown amber with "guessed". */
  guessed: boolean;
  /** Offer "＋ Make a “name” category" (or "Show the … category again" when it is hidden). */
  suggestNew?: { name: string; hidden: boolean };
}

/** Where a spend goes when nothing matches: Misc (or Other), else the last visible category. */
export function fallbackCategory(h: Household): Category {
  const visible = h.categories.filter((c) => !c.hidden);
  const found = findVisibleByName(h, 'Misc') ?? findVisibleByName(h, 'Other') ?? visible[visible.length - 1];
  if (!found) throw new Error('This household has no visible category.');
  return found;
}

/**
 * The category for one proposed spend:
 * 1. the family's own past spends with this note (known);
 * 2. a built-in strong word, e.g. coffee → Eating out (known);
 * 3. a weak word, e.g. tickets → Transport, mandir → Misc + suggest Donations (guessed);
 * 4. otherwise Misc (guessed).
 * Hidden categories are never proposed.
 */
export function categoriseRow(note: string, entries: readonly Entry[], household: Household): RowCategory {
  const guess = guessFromNote(entries, household, note);
  if (guess) return { cat: guess.cat, guessed: false };

  for (const word of significantWords(normaliseNote(note))) {
    const hint = WEAK_KEYWORDS[word];
    if (!hint) continue;
    if (hint.suggest) {
      const existing = findVisibleByName(household, hint.suggest);
      if (existing) return { cat: existing.id, guessed: true };
      const hidden = household.categories.some((c) => c.hidden && c.name.trim().toLowerCase() === hint.suggest!.toLowerCase());
      return { cat: fallbackCategory(household).id, guessed: true, suggestNew: { name: hint.suggest, hidden } };
    }
    const named = hint.cat ? findVisibleByName(household, hint.cat) : undefined;
    if (named) return { cat: named.id, guessed: true };
  }
  return { cat: fallbackCategory(household).id, guessed: true };
}
