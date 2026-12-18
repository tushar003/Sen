/**
 * Acceptance check from CLAUDE.md: totals must match the hand-calculated test month.
 * Expected values come from docs/test-month.md.
 * STATUS: drafted by Claude, awaiting the user's check of docs/test-month.md.
 */
import { entries, members, MONTH } from './__fixtures__/testMonth';
import { cashWallets, expensesInMonth, monthTotal, totalsByCategory, totalsByPerson } from './ledger';
import { formatINR } from './money';

test('the fixture has 30 expenses, 2 ATM withdrawals and 1 card bill in November', () => {
  const nov = entries.filter((e) => e.date.startsWith(MONTH));
  expect(nov.filter((e) => e.kind === 'expense')).toHaveLength(30);
  expect(nov.filter((e) => e.kind === 'atm')).toHaveLength(2);
  expect(nov.filter((e) => e.kind === 'transfer' && e.tkind === 'card')).toHaveLength(1);
  expect(expensesInMonth(entries, MONTH)).toHaveLength(30);
});

test('month total: ₹92,551.00', () => {
  expect(monthTotal(entries, MONTH)).toBe(92551_00);
  expect(formatINR(monthTotal(entries, MONTH))).toBe('₹92,551.00');
});

test('totals by category', () => {
  expect(totalsByCategory(entries, MONTH)).toEqual([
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
});

test('totals by person', () => {
  expect(totalsByPerson(entries, MONTH)).toEqual([
    { id: 't', total: 50169_00, count: 15 },
    { id: 'a', total: 41313_00, count: 12 },
    { id: 'p', total: 1069_00, count: 3 },
  ]);
});

test('cash wallets at the end of November', () => {
  expect(cashWallets(entries, members, '2026-11-30')).toEqual([
    { id: 't', balance: 1140_00 },
    { id: 'a', balance: 4014_50 },
    { id: 'p', balance: -670_00 },
  ]);
});

test('October is unaffected by November', () => {
  expect(monthTotal(entries, '2026-10')).toBe(999_00);
});
