import {
  cashWallet,
  cashWallets,
  expensesInMonth,
  monthTotal,
  recentEntries,
  totalsByCategory,
  totalsByPerson,
} from './ledger';
import type { Entry, PaymentMode } from './types';

let seq = 0;
const expense = (date: string, amount: number, by: string, mode: PaymentMode, cat = 'groc'): Entry => ({
  id: `e${++seq}`, kind: 'expense', date, amount, by, mode, cat, createdAt: seq,
});
const atm = (date: string, amount: number, by: string): Entry => ({
  id: `e${++seq}`, kind: 'atm', date, amount, by, createdAt: seq,
});
const cardBill = (date: string, amount: number, by: string): Entry => ({
  id: `e${++seq}`, kind: 'transfer', tkind: 'card', date, amount, by, createdAt: seq,
});
const handover = (date: string, amount: number, by: string, to: string, mode: PaymentMode = 'cash'): Entry => ({
  id: `e${++seq}`, kind: 'transfer', tkind: 'member', date, amount, by, to, mode, createdAt: seq,
});

describe('spending totals', () => {
  test('ATM withdrawals and transfers are never spending', () => {
    const entries = [
      expense('2026-11-05', 1000, 't', 'card'),
      atm('2026-11-06', 500000, 't'),
      cardBill('2026-11-20', 1000, 't'),
      handover('2026-11-21', 20000, 't', 'a'),
      handover('2026-11-22', 30000, 't', 'a', 'upi'),
    ];
    expect(monthTotal(entries, '2026-11')).toBe(1000);
    expect(expensesInMonth(entries, '2026-11')).toHaveLength(1);
  });

  test('only the IST calendar month counts', () => {
    const entries = [
      expense('2026-10-31', 100, 't', 'upi'),
      expense('2026-11-01', 200, 't', 'upi'),
      expense('2026-11-30', 300, 't', 'upi'),
      expense('2026-12-01', 400, 't', 'upi'),
    ];
    expect(monthTotal(entries, '2026-11')).toBe(500);
    expect(monthTotal(entries, '2026-12')).toBe(400);
    expect(monthTotal(entries, '2027-01')).toBe(0);
  });

  test('can be limited to one member', () => {
    const entries = [expense('2026-11-01', 200, 't', 'upi'), expense('2026-11-02', 300, 'a', 'upi')];
    expect(monthTotal(entries, '2026-11', 'a')).toBe(300);
  });

  test('totalsByCategory groups, counts and sorts largest first', () => {
    const entries = [
      expense('2026-11-01', 100, 't', 'upi', 'groc'),
      expense('2026-11-02', 500, 'a', 'upi', 'rent'),
      expense('2026-11-03', 150, 'a', 'cash', 'groc'),
      expense('2026-11-04', 50, 't', 'cash', 'misc'),
    ];
    expect(totalsByCategory(entries, '2026-11')).toEqual([
      { id: 'rent', total: 500, count: 1 },
      { id: 'groc', total: 250, count: 2 },
      { id: 'misc', total: 50, count: 1 },
    ]);
    expect(totalsByCategory(entries, '2026-11', 't')).toEqual([
      { id: 'groc', total: 100, count: 1 },
      { id: 'misc', total: 50, count: 1 },
    ]);
  });

  test('totalsByPerson is by who paid', () => {
    const entries = [
      expense('2026-11-01', 100, 't', 'upi'),
      expense('2026-11-02', 500, 'a', 'card'),
      expense('2026-11-03', 150, 't', 'cash'),
    ];
    expect(totalsByPerson(entries, '2026-11')).toEqual([
      { id: 'a', total: 500, count: 1 },
      { id: 't', total: 250, count: 2 },
    ]);
  });
});

describe('cashWallet', () => {
  test('starts at zero', () => {
    expect(cashWallet([], 't')).toBe(0);
  });

  test('ATM adds, cash expenses subtract, other modes do not touch it', () => {
    const entries = [
      atm('2026-11-01', 500000, 't'),
      expense('2026-11-02', 8000, 't', 'cash'),
      expense('2026-11-03', 99999, 't', 'upi'),
      expense('2026-11-03', 99999, 't', 'card'),
      expense('2026-11-03', 99999, 't', 'bank'),
      cardBill('2026-11-04', 99999, 't'),
    ];
    expect(cashWallet(entries, 't')).toBe(492000);
  });

  test('goes negative without an ATM withdrawal', () => {
    const entries = [expense('2026-11-02', 25000, 'p', 'cash')];
    expect(cashWallet(entries, 'p')).toBe(-25000);
  });

  test('a cash handover moves money from one wallet to the other', () => {
    const entries = [atm('2026-11-01', 500000, 't'), handover('2026-11-02', 200000, 't', 'a')];
    expect(cashWallet(entries, 't')).toBe(300000);
    expect(cashWallet(entries, 'a')).toBe(200000);
    expect(cashWallet(entries, 'x')).toBe(0);
  });

  test('a UPI handover does not touch cash wallets', () => {
    const entries = [handover('2026-11-02', 200000, 't', 'a', 'upi')];
    expect(cashWallet(entries, 't')).toBe(0);
    expect(cashWallet(entries, 'a')).toBe(0);
  });

  test('other members’ ATM withdrawals and cash expenses do not count', () => {
    const entries = [atm('2026-11-01', 500000, 'a'), expense('2026-11-02', 100, 'a', 'cash')];
    expect(cashWallet(entries, 't')).toBe(0);
  });

  test('upTo gives the balance at the end of a date', () => {
    const entries = [
      atm('2026-11-01', 10000, 't'),
      expense('2026-11-01', 3000, 't', 'cash'),
      expense('2026-11-02', 4000, 't', 'cash'),
    ];
    expect(cashWallet(entries, 't', '2026-10-31')).toBe(0);
    expect(cashWallet(entries, 't', '2026-11-01')).toBe(7000);
    expect(cashWallet(entries, 't', '2026-11-02')).toBe(3000);
  });

  test('cashWallets lists every member in order', () => {
    const entries = [atm('2026-11-01', 10000, 'a'), handover('2026-11-01', 4000, 'a', 'p')];
    const members = ['t', 'a', 'p'].map((id) => ({ id, name: id, joined: true }));
    expect(cashWallets(entries, members)).toEqual([
      { id: 't', balance: 0 },
      { id: 'a', balance: 6000 },
      { id: 'p', balance: 4000 },
    ]);
  });
});

test('recentEntries: newest date first, then most recently added, limited', () => {
  const a = expense('2026-11-01', 1, 't', 'upi');
  const b = atm('2026-11-03', 1, 't');
  const c = expense('2026-11-02', 1, 't', 'upi');
  const d = expense('2026-11-03', 1, 't', 'upi'); // added after b, same date
  expect(recentEntries([a, b, c, d]).map((e) => e.id)).toEqual([d.id, b.id, c.id, a.id]);
  expect(recentEntries([a, b, c, d], 2)).toHaveLength(2);
});
