import { addDays } from './dates';
import { guessFromNote, normaliseNote, quickAddSuggestions } from './quickAdd';
import { household as fixtureHousehold } from './__fixtures__/testMonth';
import type { Entry, Household, PaymentMode } from './types';

const TODAY = '2027-01-02';
const h: Household = { ...fixtureHousehold, categories: fixtureHousehold.categories.map((c) => ({ ...c })) };

let n = 0;
/** An expense `ago` days before TODAY. */
const E = (ago: number, cat: string, amount: number, mode: PaymentMode, note?: string): Entry => {
  n += 1;
  return {
    id: `e${n}`,
    kind: 'expense',
    date: addDays(TODAY, -ago),
    cat,
    amount,
    mode,
    by: 't',
    from: mode === 'cash' ? 'cash' : 'household',
    createdAt: n,
    ...(note !== undefined ? { note } : {}),
  };
};

beforeEach(() => {
  n = 0;
});

describe('normaliseNote', () => {
  test('trims, lower-cases and collapses spaces', () => {
    expect(normaliseNote('  Sabzi   Mandi ')).toBe('sabzi mandi');
    expect(normaliseNote(undefined)).toBe('');
  });
});

describe('quickAddSuggestions', () => {
  test('an empty history has no suggestions', () => {
    expect(quickAddSuggestions([], h, TODAY)).toEqual([]);
  });

  test('groups by category, normalised note and mode; skips one-offs', () => {
    const entries = [
      E(1, 'groceries', 450_00, 'cash', 'Sabzi'),
      E(3, 'groceries', 450_00, 'cash', '  sabzi '),
      E(5, 'groceries', 400_00, 'upi', 'Sabzi'), // another mode: its own group, once
      E(6, 'transport', 80_00, 'cash', 'Auto'), // once
    ];
    const s = quickAddSuggestions(entries, h, TODAY);
    expect(s).toEqual([
      { key: 'groceries|cash|sabzi', cat: 'groceries', mode: 'cash', note: 'Sabzi', amount: 450_00, count: 2, label: 'Sabzi' },
    ]);
  });

  test('the note keeps the casing of the most recent entry', () => {
    const s = quickAddSuggestions([E(1, 'groceries', 100_00, 'cash', 'DOODH'), E(9, 'groceries', 100_00, 'cash', 'Doodh')], h, TODAY);
    expect(s[0].note).toBe('DOODH');
  });

  test('an empty note is its own group per category and mode, labelled with the category', () => {
    const entries = [
      E(1, 'eatingout', 300_00, 'upi'),
      E(2, 'eatingout', 300_00, 'upi', '  '),
      E(3, 'eatingout', 300_00, 'card'),
      E(4, 'eatingout', 300_00, 'card'),
      E(5, 'eatingout', 300_00, 'upi', 'Swiggy'),
    ];
    const s = quickAddSuggestions(entries, h, TODAY);
    expect(s.map((x) => [x.key, x.label, x.note, x.count])).toEqual([
      ['eatingout|upi|', 'Eating out', '', 2],
      ['eatingout|card|', 'Eating out', '', 2],
    ]);
  });

  test('only counts the last 90 days: today and the 89 days before', () => {
    const inside = [E(0, 'rent', 100_00, 'bank', 'Rent'), E(89, 'rent', 100_00, 'bank', 'Rent')];
    expect(quickAddSuggestions(inside, h, TODAY)).toHaveLength(1);
    const edge = [E(0, 'rent', 100_00, 'bank', 'Rent'), E(90, 'rent', 100_00, 'bank', 'Rent')];
    expect(quickAddSuggestions(edge, h, TODAY)).toEqual([]);
    const future = [E(0, 'rent', 100_00, 'bank', 'Rent'), E(-1, 'rent', 100_00, 'bank', 'Rent')];
    expect(quickAddSuggestions(future, h, TODAY)).toEqual([]);
  });

  test('ignores money in, moves and hidden categories', () => {
    const hidden: Household = { ...h, categories: h.categories.map((c) => (c.id === 'gym' ? { ...c, hidden: true } : c)) };
    const entries: Entry[] = [
      { id: 'c1', kind: 'contribution', date: TODAY, amount: 1000_00, by: 't', createdAt: 1 },
      { id: 'c2', kind: 'contribution', date: TODAY, amount: 1000_00, by: 't', createdAt: 2 },
      { id: 'm1', kind: 'move', date: TODAY, amount: 500_00, by: 't', from: 'household', to: 'cash', note: 'ATM', createdAt: 3 },
      { id: 'm2', kind: 'move', date: TODAY, amount: 500_00, by: 't', from: 'household', to: 'cash', note: 'ATM', createdAt: 4 },
      E(1, 'gym', 2500_00, 'card', 'Gym'),
      E(2, 'gym', 2500_00, 'card', 'Gym'),
    ];
    expect(quickAddSuggestions(entries, hidden, TODAY)).toEqual([]);
    expect(quickAddSuggestions(entries, h, TODAY).map((s) => s.cat)).toEqual(['gym']);
  });

  test('the amount is the most frequent; a tie goes to the most recent', () => {
    const frequent = [
      E(1, 'groceries', 500_00, 'cash', 'Sabzi'),
      E(2, 'groceries', 450_00, 'cash', 'Sabzi'),
      E(3, 'groceries', 450_00, 'cash', 'Sabzi'),
    ];
    expect(quickAddSuggestions(frequent, h, TODAY)[0].amount).toBe(450_00);
    const tie = [E(5, 'groceries', 300_00, 'cash', 'Sabzi'), E(2, 'groceries', 350_00, 'cash', 'Sabzi')];
    expect(quickAddSuggestions(tie, h, TODAY)[0].amount).toBe(350_00);
    // Same day: the one made later wins.
    const sameDay = [E(2, 'groceries', 350_00, 'cash', 'Sabzi'), E(2, 'groceries', 300_00, 'cash', 'Sabzi')];
    expect(quickAddSuggestions(sameDay, h, TODAY)[0].amount).toBe(300_00);
  });

  test('score = count + spends in the last 14 days; ties go to the most recent', () => {
    const entries = [
      // Milk: 3 old spends → score 3.
      E(40, 'groceries', 60_00, 'cash', 'Milk'),
      E(41, 'groceries', 60_00, 'cash', 'Milk'),
      E(42, 'groceries', 60_00, 'cash', 'Milk'),
      // Auto: 2 recent spends (day 0 and day 13) → score 4.
      E(0, 'transport', 80_00, 'cash', 'Auto'),
      E(13, 'transport', 80_00, 'cash', 'Auto'),
      // Chai: 1 recent + 1 on day 14 (not recent) → score 3, more recent than Milk.
      E(5, 'eatingout', 20_00, 'cash', 'Chai'),
      E(14, 'eatingout', 20_00, 'cash', 'Chai'),
    ];
    expect(quickAddSuggestions(entries, h, TODAY).map((s) => s.label)).toEqual(['Auto', 'Chai', 'Milk']);
  });

  test('returns at most `max`, default 6', () => {
    const cats = ['groceries', 'rent', 'househelp', 'utilities', 'school', 'shopping', 'clothes', 'eatingout'];
    const entries = cats.flatMap((c, i) => [E(i, c, 100_00, 'upi', c), E(i + 1, c, 100_00, 'upi', c)]);
    expect(quickAddSuggestions(entries, h, TODAY)).toHaveLength(6);
    expect(quickAddSuggestions(entries, h, TODAY, 2).map((s) => s.cat)).toEqual(['groceries', 'rent']);
    expect(quickAddSuggestions(entries, h, TODAY, 0)).toEqual([]);
  });

  test('is deterministic whatever the order of the entries', () => {
    const entries = [
      E(1, 'groceries', 450_00, 'cash', 'Sabzi'),
      E(1, 'groceries', 450_00, 'cash', 'Sabzi'),
      E(1, 'transport', 80_00, 'cash', 'Auto'),
      E(1, 'transport', 80_00, 'cash', 'Auto'),
    ];
    const forward = quickAddSuggestions(entries, h, TODAY);
    expect(quickAddSuggestions([...entries].reverse(), h, TODAY)).toEqual(forward);
  });
});

describe('guessFromNote', () => {
  test('uses the family’s own notes first: the same note, with its most used category and mode', () => {
    const entries = [
      E(1, 'misc', 100_00, 'upi', 'Sabzi'), // the family files sabzi under Misc
      E(2, 'misc', 100_00, 'cash', 'sabzi'),
      E(3, 'misc', 100_00, 'cash', 'Sabzi'),
    ];
    expect(guessFromNote(entries, h, '  SABZI ')).toEqual({ cat: 'misc', mode: 'cash', from: 'sabzi', source: 'history' });
  });

  test('matches on the first significant word when the whole note is new', () => {
    const entries = [E(1, 'househelp', 6000_00, 'cash', 'Cook salary'), E(2, 'misc', 50_00, 'upi', 'Salary advance')];
    expect(guessFromNote(entries, h, 'cook december')).toEqual({ cat: 'househelp', mode: 'cash', from: 'cook', source: 'history' });
    // Stop words and numbers are skipped.
    expect(guessFromNote(entries, h, 'for the cook 500')?.cat).toBe('househelp');
  });

  test('a category tie goes to the most recent', () => {
    const entries = [E(5, 'shopping', 100_00, 'upi', 'Gift'), E(1, 'clothes', 100_00, 'card', 'Gift')];
    expect(guessFromNote(entries, h, 'gift')).toMatchObject({ cat: 'clothes', mode: 'card' });
  });

  test('ignores hidden categories, money in and moves in the history', () => {
    const hidden: Household = { ...h, categories: h.categories.map((c) => (c.id === 'misc' ? { ...c, hidden: true } : c)) };
    const entries: Entry[] = [
      E(1, 'misc', 100_00, 'upi', 'Sabzi'),
      { id: 'm', kind: 'move', date: TODAY, amount: 500_00, by: 't', from: 'household', to: 'cash', note: 'Sabzi', createdAt: 99 },
    ];
    // Falls through to the keyword list.
    expect(guessFromNote(entries, hidden, 'sabzi')).toEqual({ cat: 'groceries', mode: null, from: 'sabzi', source: 'keyword' });
  });

  test.each([
    ['sabji', 'groceries'],
    ['Doodh', 'groceries'],
    ['blinkit order', 'groceries'],
    ['Rapido', 'transport'],
    ['petrol', 'transport'],
    ['kaamwali bai', 'househelp'],
    ['bijli bill', 'utilities'],
    ['Jio recharge', 'utilities'],
    ['zomato', 'eatingout'],
    ['kiraya', 'rent'],
    ['tuition', 'school'],
    ['gym', 'gym'],
  ])('keyword fallback: “%s” → %s', (note, cat) => {
    expect(guessFromNote([], h, note)?.cat).toBe(cat);
  });

  test('keywords map by the default category’s name, so custom ids work, and never to a hidden or missing one', () => {
    const custom: Household = {
      ...h,
      categories: [
        { id: 'k1', name: 'Groceries', hidden: false },
        { id: 'k2', name: 'Transport', hidden: true },
        { id: 'k3', name: 'Pet care', hidden: false },
      ],
    };
    expect(guessFromNote([], custom, 'sabzi')).toMatchObject({ cat: 'k1', source: 'keyword' });
    expect(guessFromNote([], custom, 'auto')).toBeNull(); // Transport is hidden
    expect(guessFromNote([], custom, 'gym')).toBeNull(); // no Gym here
  });

  test('a custom category is learnt from the family’s own notes', () => {
    const custom: Household = { ...h, categories: [...h.categories, { id: 'pet', name: 'Pet care', hidden: false }] };
    const entries = [E(1, 'pet', 800_00, 'upi', 'Bruno food')];
    expect(guessFromNote(entries, custom, 'bruno')).toMatchObject({ cat: 'pet', mode: 'upi' });
  });

  test('returns null when unsure, and never guesses an amount', () => {
    expect(guessFromNote([], h, '')).toBeNull();
    expect(guessFromNote([], h, '   ')).toBeNull();
    expect(guessFromNote([], h, '500')).toBeNull();
    expect(guessFromNote([], h, 'xyz something')).toBeNull();
    const g = guessFromNote([], h, 'sabzi');
    expect(g && Object.keys(g).sort()).toEqual(['cat', 'from', 'mode', 'source']);
  });
});
