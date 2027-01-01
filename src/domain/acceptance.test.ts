/**
 * Acceptance check from CLAUDE.md: totals must match the hand-calculated test month.
 * Expected values come from docs/test-month.md.
 * STATUS: confirmed by the user on 2027-01-01 (wallets redesign). The everyday
 * spending totals were first confirmed on 2026-12-18.
 * Change these numbers only with the user's agreement.
 */
import { entries, members, MONTH, wallets } from './__fixtures__/testMonth';
import {
  averageEveryday,
  contributionsByMember,
  dailyBars,
  expensesIn,
  monthlyBars,
  monthSummary,
  spent,
  totalsByCategory,
  totalsByPerson,
  walletBalances,
} from './ledger';
import { formatINR } from './money';

test('the fixture has 30 everyday expenses, 1 Travel expense, 2 contributions and 5 moves in November', () => {
  const nov = entries.filter((e) => e.date.startsWith(MONTH));
  expect(expensesIn(entries, MONTH, 'everyday')).toHaveLength(30);
  expect(expensesIn(entries, MONTH, 'reserved')).toHaveLength(1);
  expect(nov.filter((e) => e.kind === 'contribution')).toHaveLength(2);
  expect(nov.filter((e) => e.kind === 'move')).toHaveLength(5);
  expect(members).toHaveLength(3);
});

test('spent this month (everyday): ₹92,551.00; Travel spending kept apart: ₹6,500.00', () => {
  expect(formatINR(spent(entries, MONTH, 'everyday'))).toBe('₹92,551.00');
  expect(spent(entries, MONTH, 'reserved')).toBe(6500_00);
  expect(spent(entries, MONTH, 'all')).toBe(99051_00);
});

test('everyday totals by category and by person are the confirmed ones', () => {
  expect(totalsByCategory(entries, MONTH, 'everyday')).toEqual([
    { id: 'rent', total: 35000_00, count: 1 },
    { id: 'school', total: 18000_00, count: 1 },
    { id: 'groceries', total: 8607_00, count: 6 },
    { id: 'househelp', total: 7500_00, count: 2 },
    { id: 'eatingout', total: 5250_00, count: 4 },
    { id: 'clothes', total: 4598_00, count: 2 },
    { id: 'utilities', total: 4249_00, count: 4 },
    { id: 'shopping', total: 3548_00, count: 2 },
    { id: 'gym', total: 2500_00, count: 1 },
    { id: 'transport', total: 2450_00, count: 4 },
    { id: 'misc', total: 849_00, count: 3 },
  ]);
  expect(totalsByPerson(entries, MONTH, 'everyday')).toEqual([
    { id: 't', total: 50169_00, count: 15 },
    { id: 'a', total: 41313_00, count: 12 },
    { id: 'p', total: 1069_00, count: 3 },
  ]);
});

test('the pie chart (all spending) includes the Travel train tickets under Transport', () => {
  const all = totalsByCategory(entries, MONTH, 'all');
  expect(all.slice(0, 4)).toEqual([
    { id: 'rent', total: 35000_00, count: 1 },
    { id: 'school', total: 18000_00, count: 1 },
    { id: 'transport', total: 8950_00, count: 5 },
    { id: 'groceries', total: 8607_00, count: 6 },
  ]);
  expect(all.reduce((t, c) => t + c.total, 0)).toBe(99051_00);
});

test('contributions: Tushar ₹70,000.00, Asha ₹30,000.00', () => {
  expect(contributionsByMember(entries, MONTH)).toEqual([
    { id: 't', total: 70000_00, count: 1 },
    { id: 'a', total: 30000_00, count: 1 },
  ]);
});

test('November closing statement', () => {
  const s = monthSummary(entries, wallets, MONTH);
  expect(s.wallets).toEqual([
    {
      id: 'household',
      opening: 49001_00,
      contributed: 100000_00,
      spent: 82035_50,
      movedIn: [
        { id: 'travel', total: 3000_00, count: 1 },
        { id: 'cash', total: 1000_00, count: 1 },
      ],
      movedOut: [
        { id: 'travel', total: 20000_00, count: 1 },
        { id: 'cash', total: 15000_00, count: 2 },
      ],
      closing: 35965_50,
    },
    {
      id: 'cash',
      opening: 0,
      contributed: 0,
      spent: 10515_50,
      movedIn: [{ id: 'household', total: 15000_00, count: 2 }],
      movedOut: [{ id: 'household', total: 1000_00, count: 1 }],
      closing: 3484_50,
    },
    {
      id: 'travel',
      opening: 0,
      contributed: 0,
      spent: 6500_00,
      movedIn: [{ id: 'household', total: 20000_00, count: 1 }],
      movedOut: [{ id: 'household', total: 3000_00, count: 1 }],
      closing: 10500_00,
    },
  ]);
  expect(s.opening).toBe(49001_00);
  expect(s.available).toBe(152001_00); // 49,001 carried over + 1,00,000 contributed + 3,000 back from Travel
  expect(s.spent).toBe(92551_00);
  expect(s.reservedSpent).toBe(6500_00);
  expect(s.remaining).toBe(39450_00); // Household 35,965.50 + Cash 3,484.50
  expect(s.ratio).toBeCloseTo(0.2595, 4);
  expect(s.level).toBe('amber');
});

test('October closed with ₹49,001.00, which November opened with', () => {
  const oct = monthSummary(entries, wallets, '2026-10');
  expect(oct.available).toBe(50000_00);
  expect(oct.spent).toBe(999_00);
  expect(oct.remaining).toBe(49001_00);
  expect(oct.level).toBe('green');
  expect(walletBalances(entries, wallets, '2026-10-31')).toEqual([
    { id: 'household', balance: 49001_00 },
    { id: 'cash', balance: 0 },
    { id: 'travel', balance: 0 },
  ]);
});

test('report bars and averages', () => {
  const months = monthlyBars(entries, MONTH, 12);
  expect(months).toHaveLength(12);
  expect(months.slice(-2)).toEqual([
    { period: '2026-10', everyday: 999_00, reserved: 0 },
    { period: '2026-11', everyday: 92551_00, reserved: 6500_00 },
  ]);
  // Only October and November count: the household started in October.
  expect(averageEveryday(months, entries)).toBe(46775_00);

  const days = dailyBars(entries, MONTH);
  expect(days).toHaveLength(30);
  expect(days[0]).toEqual({ period: '2026-11-01', everyday: 41000_00, reserved: 0 });
  expect(days[17]).toEqual({ period: '2026-11-18', everyday: 450_00, reserved: 6500_00 });
  expect(averageEveryday(days, entries)).toBe(3085_03); // 92,551 ÷ 30 days
});
