import {
  averageEveryday,
  availableToMove,
  dailyBars,
  filterEntries,
  groupByDay,
  lastDay,
  monthlyBars,
  monthSummary,
  recentEntries,
  remainingLevel,
  spent,
  topWithOther,
  totalsByCategory,
  walletBalance,
  walletMonth,
} from './ledger';
import type { Entry, PaymentMode, Wallet } from './types';

let seq = 0;
const expense = (date: string, amount: number, mode: PaymentMode, from = mode === 'cash' ? 'cash' : 'household', cat = 'groc'): Entry => ({
  id: `e${++seq}`, kind: 'expense', date, amount, by: 't', mode, cat, from, createdAt: seq,
});
const topUp = (date: string, amount: number, by = 't'): Entry => ({
  id: `e${++seq}`, kind: 'contribution', date, amount, by, createdAt: seq,
});
const move = (date: string, amount: number, from: string, to: string): Entry => ({
  id: `e${++seq}`, kind: 'move', date, amount, by: 't', from, to, createdAt: seq,
});

const wallets: Wallet[] = [
  { id: 'household', name: 'Household', kind: 'household', closed: false },
  { id: 'cash', name: 'Cash', kind: 'cash', closed: false },
  { id: 'travel', name: 'Travel', kind: 'reserved', closed: false },
];

describe('wallet balances', () => {
  test('UPI, card and bank come out of Household; cash comes out of Cash', () => {
    const entries = [
      topUp('2026-11-01', 100000),
      expense('2026-11-02', 100, 'upi'),
      expense('2026-11-02', 200, 'card'),
      expense('2026-11-02', 300, 'bank'),
      move('2026-11-03', 5000, 'household', 'cash'), // ATM
      expense('2026-11-04', 800, 'cash'),
    ];
    expect(walletBalance(entries, 'household')).toBe(100000 - 600 - 5000);
    expect(walletBalance(entries, 'cash')).toBe(4200);
  });

  test('contributions only ever go into Household', () => {
    const entries = [topUp('2026-11-01', 500)];
    expect(walletBalance(entries, 'household')).toBe(500);
    expect(walletBalance(entries, 'cash')).toBe(0);
  });

  test('expenses may take a wallet negative', () => {
    expect(walletBalance([expense('2026-11-02', 2500, 'cash')], 'cash')).toBe(-2500);
  });

  test('upTo and exceptId', () => {
    const a = topUp('2026-11-01', 1000);
    const b = expense('2026-11-05', 300, 'upi');
    expect(walletBalance([a, b], 'household', '2026-11-04')).toBe(1000);
    expect(walletBalance([a, b], 'household', undefined, b.id)).toBe(1000);
  });

  test('availableToMove is the source balance on the move’s date, without the move', () => {
    const a = topUp('2026-11-01', 1000);
    const later = topUp('2026-11-20', 9000);
    const m = move('2026-11-10', 400, 'household', 'travel');
    expect(availableToMove([a, later, m], 'household', '2026-11-10', m.id)).toBe(1000);
    expect(availableToMove([a, later, m], 'household', '2026-11-20')).toBe(9600);
  });
});

describe('spending', () => {
  test('contributions and moves are never spending', () => {
    const entries = [topUp('2026-11-01', 100000), move('2026-11-02', 5000, 'household', 'cash'), expense('2026-11-03', 700, 'upi')];
    expect(spent(entries, '2026-11')).toBe(700);
  });

  test('everyday and reserved spending are counted apart', () => {
    const entries = [expense('2026-11-03', 700, 'upi'), expense('2026-11-04', 200, 'cash'), expense('2026-11-05', 5000, 'card', 'travel')];
    expect(spent(entries, '2026-11', 'everyday')).toBe(900);
    expect(spent(entries, '2026-11', 'reserved')).toBe(5000);
    expect(spent(entries, '2026-11', 'all')).toBe(5900);
  });

  test('a period can be a single day', () => {
    const entries = [expense('2026-11-03', 700, 'upi'), expense('2026-11-04', 200, 'upi', 'household', 'rent')];
    expect(spent(entries, '2026-11-04')).toBe(200);
    expect(totalsByCategory(entries, '2026-11-04')).toEqual([{ id: 'rent', total: 200, count: 1 }]);
  });
});

describe('month summary', () => {
  test('leftovers carry over: topping up adds on top of last month’s closing', () => {
    const entries = [topUp('2026-10-01', 50000), expense('2026-10-10', 38000, 'upi'), topUp('2026-11-01', 100000)];
    const nov = monthSummary(entries, wallets, '2026-11');
    expect(nov.opening).toBe(12000);
    expect(nov.available).toBe(112000);
    expect(nov.remaining).toBe(112000);
    expect(nov.level).toBe('green');
  });

  test('ATM and deposits just change pockets: available and remaining stay the same', () => {
    const base = [topUp('2026-11-01', 100000)];
    const withAtm = [...base, move('2026-11-02', 10000, 'household', 'cash'), move('2026-11-03', 2000, 'cash', 'household')];
    const a = monthSummary(base, wallets, '2026-11');
    const b = monthSummary(withAtm, wallets, '2026-11');
    expect([b.available, b.remaining]).toEqual([a.available, a.remaining]);
  });

  test('moving to Travel lowers remaining but not available; moving back raises both', () => {
    const entries = [topUp('2026-11-01', 100000), move('2026-11-02', 20000, 'household', 'travel')];
    const s = monthSummary(entries, wallets, '2026-11');
    expect([s.available, s.remaining]).toEqual([100000, 80000]);
    const back = monthSummary([...entries, move('2026-11-09', 5000, 'travel', 'household')], wallets, '2026-11');
    expect([back.available, back.remaining]).toEqual([105000, 85000]);
  });

  test('Travel spending stays out of Spent this month and does not touch remaining', () => {
    const entries = [topUp('2026-11-01', 100000), move('2026-11-02', 20000, 'household', 'travel'), expense('2026-11-05', 12000, 'card', 'travel')];
    const s = monthSummary(entries, wallets, '2026-11');
    expect(s.spent).toBe(0);
    expect(s.reservedSpent).toBe(12000);
    expect(s.remaining).toBe(80000);
    expect(walletMonth(entries, 'travel', '2026-11').closing).toBe(8000);
  });

  test('editing a past month changes its closing and the next opening', () => {
    const entries = [topUp('2026-10-01', 50000)];
    expect(monthSummary(entries, wallets, '2026-11').opening).toBe(50000);
    const late = expense('2026-10-28', 2000, 'upi');
    expect(monthSummary([...entries, late], wallets, '2026-10').remaining).toBe(48000);
    expect(monthSummary([...entries, late], wallets, '2026-11').opening).toBe(48000);
  });
});

describe('remainingLevel', () => {
  test.each([
    [41, 'green'],
    [40, 'amber'],
    [21, 'amber'],
    [20, 'red'],
    [0, 'red'],
    [-5, 'red'],
  ])('%p%% left is %p', (left, level) => {
    expect(remainingLevel(left * 1000, 100000).level).toBe(level);
  });

  test('nothing available yet is empty, not red, unless money was spent anyway', () => {
    expect(remainingLevel(0, 0)).toEqual({ ratio: null, level: 'empty' });
    expect(remainingLevel(-500, 0)).toEqual({ ratio: null, level: 'red' });
  });
});

describe('report bars', () => {
  test('lastDay handles month lengths and leap years', () => {
    expect(lastDay('2026-11')).toBe('2026-11-30');
    expect(lastDay('2026-12')).toBe('2026-12-31');
    expect(lastDay('2028-02')).toBe('2028-02-29');
  });

  test('monthly bars end with the given month and cross years', () => {
    const bars = monthlyBars([expense('2026-01-05', 100, 'upi')], '2026-02', 3);
    expect(bars.map((b) => [b.period, b.everyday])).toEqual([
      ['2025-12', 0],
      ['2026-01', 100],
      ['2026-02', 0],
    ]);
  });

  test('daily bars split everyday and reserved spending', () => {
    const bars = dailyBars([expense('2026-02-03', 100, 'upi'), expense('2026-02-03', 900, 'card', 'travel')], '2026-02');
    expect(bars).toHaveLength(28);
    expect(bars[2]).toEqual({ period: '2026-02-03', everyday: 100, reserved: 900 });
  });

  test('the average leaves out bars before the first entry and after `last`', () => {
    const entries = [expense('2026-11-10', 1000, 'upi'), expense('2026-11-11', 2001, 'upi')];
    const bars = dailyBars(entries, '2026-11');
    expect(averageEveryday(bars, entries, '2026-11-12')).toBe(1000); // 10th, 11th, 12th: 3,001 ÷ 3, rounded
    expect(averageEveryday(bars, [])).toBe(0);
  });
});

test('recentEntries: newest date first, then most recently added, limited', () => {
  const a = expense('2026-11-01', 1, 'upi');
  const b = topUp('2026-11-03', 1);
  const c = expense('2026-11-02', 1, 'upi');
  const d = expense('2026-11-03', 1, 'upi'); // added after b, same date
  expect(recentEntries([a, b, c, d]).map((e) => e.id)).toEqual([d.id, b.id, c.id, a.id]);
  expect(recentEntries([a, b, c, d], 2)).toHaveLength(2);
});

describe('history filters', () => {
  const entries = [
    topUp('2026-11-01', 1000, 'a'),
    move('2026-11-02', 300, 'household', 'cash'),
    expense('2026-11-02', 50, 'cash', 'cash', 'groc'),
    expense('2026-11-03', 70, 'upi', 'household', 'rent'),
    expense('2026-11-03', 90, 'card', 'travel', 'rent'),
    expense('2026-12-01', 5, 'upi'),
  ];

  test('by period, wallet, category and person', () => {
    expect(filterEntries(entries, { period: '2026-11' })).toHaveLength(5);
    expect(filterEntries(entries, { period: '2026-11', wallet: 'cash' }).map((e) => e.kind)).toEqual(['move', 'expense']);
    expect(filterEntries(entries, { period: '2026-11', wallet: 'household' })).toHaveLength(3); // contribution, move, rent
    expect(filterEntries(entries, { period: '2026-11', cat: 'rent' })).toHaveLength(2);
    expect(filterEntries(entries, { period: '2026-11', member: 'a' }).map((e) => e.kind)).toEqual(['contribution']);
    expect(filterEntries(entries, { period: '2026-11-03', wallet: 'travel' })).toHaveLength(1);
  });

  test('grouped by day, newest first, with each day’s spending', () => {
    const days = groupByDay(filterEntries(entries, { period: '2026-11' }));
    expect(days.map((d) => [d.date, d.entries.length, d.spent])).toEqual([
      ['2026-11-03', 2, 160],
      ['2026-11-02', 2, 50],
      ['2026-11-01', 1, 0],
    ]);
  });
});

test('topWithOther folds the tail into Other, but never a lone item', () => {
  const t = (id: string, total: number) => ({ id, total, count: 1 });
  const five = [t('a', 50), t('b', 40), t('c', 30), t('d', 20), t('e', 10)];
  expect(topWithOther(five, 4)).toEqual(five); // a single "other" would just be e
  expect(topWithOther([...five, t('f', 5)], 4)).toEqual([...five.slice(0, 4), { id: 'other', total: 15, count: 2 }]);
  expect(topWithOther([], 4)).toEqual([]);
});
