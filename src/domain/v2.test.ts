/** Sen v2 domain: money in as cash, the per-day figure, month comparison, share text and CSV. */
import * as fx from './__fixtures__/testMonth';
import { CSV_HEADER, csvFileName, entriesToCsv, paiseToPlain } from './csv';
import { draftFromEntry, draftToEntry, newDraft } from './entryDraft';
import { compareToPreviousMonth, daysLeftIncludingToday, moneyInByMember, perDay } from './insights';
import { monthSummary, spent, walletBalance } from './ledger';
import { comparisonText, monthShareText, whatsappLink } from './share';
import type { AppState, Entry } from './types';
import { validateEntry } from './validate';

const wallets = fx.wallets;
const base = (id: string, date: string, amount: number): Entry =>
  ({ id, kind: 'contribution', date, amount, by: 't', createdAt: 1 }) as Entry;

describe('money in as cash (build item 1)', () => {
  test('₹2,000.00 in as cash raises Cash, Available and Remaining by 200000; Spent and Household unchanged', () => {
    const before = [base('h1', '2027-01-01', 1000000)];
    const after = [...before, { ...base('c1', '2027-01-02', 200000), to: 'cash' } as Entry];
    const s0 = monthSummary(before, wallets, '2027-01');
    const s1 = monthSummary(after, wallets, '2027-01');
    expect(walletBalance(after, 'cash') - walletBalance(before, 'cash')).toBe(200000);
    expect(s1.available - s0.available).toBe(200000);
    expect(s1.remaining - s0.remaining).toBe(200000);
    expect(s1.spent).toBe(0);
    expect(walletBalance(after, 'household')).toBe(walletBalance(before, 'household'));
    expect(s1.wallets.find((w) => w.id === 'cash')?.contributed).toBe(200000);
    expect(s1.wallets.find((w) => w.id === 'household')?.contributed).toBe(1000000);
    expect(moneyInByMember(after, '2027-01', 'cash')).toEqual([{ id: 't', total: 200000, count: 1 }]);
    expect(moneyInByMember(after, '2027-01', 'household')).toEqual([{ id: 't', total: 1000000, count: 1 }]);
  });

  test('the form saves to: cash only when Came as is Cash; validate refuses any other destination', () => {
    const state: AppState = { v: 1, household: fx.household, me: 't', lastMode: 'upi', entries: [] };
    const d = { ...newDraft(state, '2027-01-02', 'contribution'), amount: '2000' };
    expect(d.into ?? 'household').toBe('household');
    const inBank = draftToEntry(d, state, '2027-01-02', { id: 'a', createdAt: 1 });
    expect(inBank.ok && inBank.entry).not.toHaveProperty('to');
    const inCash = draftToEntry({ ...d, into: 'cash' }, state, '2027-01-02', { id: 'b', createdAt: 1 });
    expect(inCash.ok && inCash.entry).toMatchObject({ kind: 'contribution', to: 'cash', amount: 200000 });
    if (inCash.ok) expect(draftFromEntry(inCash.entry, state).into).toBe('cash');
    expect(validateEntry({ ...base('x', '2027-01-01', 100), to: 'cash' }, fx.household, [], '2027-01-02')).toMatchObject({ ok: true });
    expect(validateEntry({ ...base('x', '2027-01-01', 100), to: 'travel' }, fx.household, [], '2027-01-02')).toEqual({
      ok: false,
      error: 'Money in goes to Bank & UPI or Cash.',
    });
  });
});

describe('per day and comparison (build item 2)', () => {
  test('perDay(3612500, 2027-01-01, 2027-01) is 116532: 31 days, today included, rounded down', () => {
    expect(daysLeftIncludingToday('2027-01-01', '2027-01')).toBe(31);
    expect(perDay(3612500, '2027-01-01', '2027-01')).toBe(116532);
    expect(perDay(100, '2027-01-31', '2027-01')).toBe(100);
    expect(perDay(0, '2027-01-10', '2027-01')).toBe(0);
    expect(perDay(-500, '2027-01-10', '2027-01')).toBe(0);
  });

  test('compareToPreviousMonth: November minus October; null when the month before had no spending', () => {
    expect(compareToPreviousMonth(fx.entries, wallets, '2026-11')).toBe(92551_00 - 999_00);
    expect(compareToPreviousMonth(fx.entries, wallets, '2026-10')).toBeNull();
    expect(compareToPreviousMonth(fx.entries, wallets, '2026-12')).toBe(-92551_00);
    expect(comparisonText(-210000, '2026-12')).toBe('₹2,100.00 less than November');
    expect(comparisonText(210000, '2026-12')).toBe('₹2,100.00 more than November');
    expect(comparisonText(0, '2026-12')).toBe('Same as November');
    expect(comparisonText(null, '2026-12')).toBeNull();
  });
});

describe('share text (build item 8)', () => {
  const FULL = [
    'Agarwal Family · November 2026',
    'Spent ₹92,551.00 (₹91,552.00 more than October)',
    'Rent ₹35,000.00 · School fees ₹18,000.00 · Groceries ₹8,607.00 · Other ₹30,944.00',
    'Paid: Tushar ₹50,169.00 · Asha ₹41,313.00 · Maa ₹1,069.00',
    'Money in: Tushar ₹70,000.00 · Asha ₹30,000.00',
    'Left: ₹39,450.00 · Kept aside: ₹10,500.00',
    'Sent from Sen',
  ].join('\n');

  test('the test month gives the fixed text, with amounts equal to monthSummary', () => {
    expect(monthShareText(fx.entries, fx.household, fx.MONTH)).toBe(FULL);
    const s = monthSummary(fx.entries, wallets, fx.MONTH);
    expect(s.spent).toBe(92551_00);
    expect(s.remaining).toBe(39450_00);
    expect(spent(fx.entries, fx.MONTH, 'everyday', 't') + spent(fx.entries, fx.MONTH, 'everyday', 'a') + spent(fx.entries, fx.MONTH, 'everyday', 'p')).toBe(s.spent);
  });

  test('Totals only keeps the heading, spending, Left and the sign-off', () => {
    expect(monthShareText(fx.entries, fx.household, fx.MONTH, { totalsOnly: true })).toBe(
      ['Agarwal Family · November 2026', 'Spent ₹92,551.00 (₹91,552.00 more than October)', 'Left: ₹39,450.00 · Kept aside: ₹10,500.00', 'Sent from Sen'].join('\n'),
    );
  });

  test('no comparison without a month before; no Left for a spend-only household; empty lines dropped', () => {
    const spendOnly: Entry[] = [{ id: 'e', kind: 'expense', date: '2027-01-01', amount: 45000, cat: 'groceries', mode: 'upi', from: 'household', by: 't', createdAt: 1 }];
    const h = { ...fx.household, wallets: fx.wallets.slice(0, 2) };
    expect(monthShareText(spendOnly, h, '2027-01')).toBe(
      ['Agarwal Family · January 2027', 'Spent ₹450.00', 'Groceries ₹450.00', 'Paid: Tushar ₹450.00', 'Sent from Sen'].join('\n'),
    );
  });

  test('the month in progress says "so far" and is not compared with the month before', () => {
    const jan: Entry[] = [
      ...fx.entries.map((e) => ({ ...e, date: e.date.replace('2026-11', '2026-12') })),
      { id: 'j1', kind: 'expense', date: '2027-01-01', amount: 75000, cat: 'groceries', mode: 'upi', from: 'household', by: 'a', createdAt: 99 },
    ];
    const text = monthShareText(jan, fx.household, '2027-01', { current: true });
    expect(text).toContain('Spent so far ₹750.00');
    expect(text).not.toContain('than December');
    expect(text).not.toContain(' than ');
    // The same month, once it's over, keeps its comparison.
    expect(monthShareText(jan, fx.household, '2027-01')).toContain('than December');
    expect(monthShareText(jan, fx.household, '2027-01', { current: true, totalsOnly: true })).toBe(
      monthShareText(jan, fx.household, '2027-01', { current: true }).split('\n').filter((l, i, all) => i < 2 || l.startsWith('Left') || i === all.length - 1).join('\n'),
    );
  });

  test('the WhatsApp fallback link encodes the text', () => {
    expect(whatsappLink('Spent ₹1.00')).toBe(`https://wa.me/?text=${encodeURIComponent('Spent ₹1.00')}`);
  });
});

describe('CSV (build item 2)', () => {
  test('header, one row per entry, oldest first; Spent rows add up to the month’s spending', () => {
    const csv = entriesToCsv(fx.entries, fx.household);
    const lines = csv.trimEnd().split('\r\n');
    expect(lines[0]).toBe(CSV_HEADER);
    expect(lines).toHaveLength(fx.entries.length + 1);
    expect(lines[1]).toBe('2026-10-01,Money in,50000.00,,,Tushar,Bank & UPI,');
    const novSpent = lines
      .slice(1)
      .map((l) => l.split(','))
      .filter((c) => c[0].startsWith('2026-11') && c[1] === 'Spent')
      .reduce((t, c) => t + Math.round(Number(c[2]) * 100), 0);
    expect(novSpent).toBe(spent(fx.entries, fx.MONTH, 'all'));
    expect(csv).toContain('2026-11-01,Move,10000.00,,,Asha,Bank & UPI → Cash in hand,ATM');
  });

  test('quotes commas, quotes and line breaks; 5 paise is 0.05', () => {
    const e: Entry[] = [
      { id: 'q', kind: 'expense', date: '2027-01-01', amount: 5, cat: 'misc', mode: 'cash', from: 'cash', by: 'a', note: 'Tea, "special"\nand snacks', createdAt: 1 },
      { id: 'c', kind: 'contribution', date: '2027-01-02', amount: 100, by: 't', to: 'cash', createdAt: 2 },
    ];
    const csv = entriesToCsv(e, fx.household);
    expect(csv).toBe(
      `${CSV_HEADER}\r\n2027-01-01,Spent,0.05,Misc,Cash,Asha,Cash in hand,"Tea, ""special""\nand snacks"\r\n2027-01-02,Money in,1.00,,,Tushar,Cash in hand,\r\n`,
    );
    expect(paiseToPlain(284050)).toBe('2840.50');
    expect(csvFileName('Sharma Family', '2027-01-01')).toBe('sen-sharma-family-2027-01-01.csv');
  });
});
