/**
 * The acceptance test month: November 2026 for the Agarwal Family.
 * Readable copy with hand-calculated totals: docs/test-month.md (keep the two in step).
 *
 * Amounts are integer paise written as rupees_paise, so 2840_50 is ₹2,840.50.
 */
import type { Category, Entry, Household, Member, PaymentMode, Wallet } from '../types';

export const MONTH = '2026-11';

export const members: Member[] = [
  { id: 't', name: 'Tushar', joined: true },
  { id: 'a', name: 'Asha', joined: true },
  { id: 'p', name: 'Maa', joined: false },
];

export const categories: Category[] = [
  { id: 'groceries', name: 'Groceries', hidden: false },
  { id: 'rent', name: 'Rent', hidden: false },
  { id: 'househelp', name: 'House help', hidden: false },
  { id: 'utilities', name: 'Utilities', hidden: false },
  { id: 'school', name: 'School fees', hidden: false },
  { id: 'shopping', name: 'Shopping', hidden: false },
  { id: 'clothes', name: 'Clothes', hidden: false },
  { id: 'eatingout', name: 'Eating out', hidden: false },
  { id: 'transport', name: 'Transport', hidden: false },
  { id: 'gym', name: 'Gym', hidden: false },
  { id: 'misc', name: 'Misc', hidden: false },
];

export const wallets: Wallet[] = [
  { id: 'household', name: 'Household', kind: 'household', closed: false },
  { id: 'cash', name: 'Cash', kind: 'cash', closed: false },
  { id: 'travel', name: 'Travel', kind: 'reserved', closed: false },
];

export const household: Household = { name: 'Agarwal Family', code: '482913', members, categories, wallets };

let n = 0;
const next = () => ++n;
/** An expense. Cash ones come out of the Cash wallet, the rest out of Household unless `from` says otherwise. */
const E = (day: string, cat: string, amount: number, mode: PaymentMode, by: string, note: string, from?: string): Entry => {
  const i = next();
  return { id: `x${i}`, kind: 'expense', date: day, cat, amount, mode, by, note, from: from ?? (mode === 'cash' ? 'cash' : 'household'), createdAt: i };
};
const C = (id: string, day: string, amount: number, by: string): Entry => ({
  id, kind: 'contribution', date: day, amount, by, createdAt: next(),
});
const M = (id: string, day: string, amount: number, by: string, from: string, to: string, note: string): Entry => ({
  id, kind: 'move', date: day, amount, by, from, to, note, createdAt: next(),
});

export const entries: Entry[] = [
  // October: its closing (Household ₹49,001.00) carries into November.
  C('oct1', '2026-10-01', 50000_00, 't'),
  E('2026-10-31', 'groceries', 999_00, 'upi', 'a', 'October groceries (outside the month)'),

  // The 30 November expenses (numbered as in docs/test-month.md).
  E('2026-11-01', 'rent', 35000_00, 'bank', 't', 'Flat rent'), //            1
  E('2026-11-01', 'househelp', 6000_00, 'cash', 'a', 'Cook salary'), //     2
  E('2026-11-02', 'groceries', 2840_50, 'upi', 'a', 'BigBasket'), //        3
  E('2026-11-03', 'transport', 80_00, 'cash', 't', 'Auto'), //              4
  E('2026-11-04', 'utilities', 1920_00, 'upi', 't', 'Electricity'), //     5
  E('2026-11-05', 'school', 18000_00, 'bank', 'a', 'Term fees'), //         6
  E('2026-11-06', 'eatingout', 1450_00, 'card', 't', 'Dinner out'), //     7
  E('2026-11-07', 'gym', 2500_00, 'card', 't', 'Gym membership'), //       8
  E('2026-11-08', 'groceries', 640_00, 'cash', 't', 'Vegetables'), //      9
  E('2026-11-09', 'utilities', 399_00, 'upi', 'p', 'Mobile recharge'), // 10
  E('2026-11-10', 'clothes', 3299_00, 'card', 'a', 'Winter jacket'), //   11
  E('2026-11-11', 'transport', 120_00, 'cash', 'a', 'Auto'), //            12
  E('2026-11-12', 'shopping', 1199_00, 'upi', 'a', 'Amazon'), //           13
  E('2026-11-13', 'misc', 250_00, 'cash', 'p', 'Temple donation'), //     14
  E('2026-11-14', 'groceries', 1235_75, 'upi', 'a', 'Zepto'), //          15
  E('2026-11-15', 'eatingout', 860_00, 'upi', 't', 'Swiggy'), //           16
  E('2026-11-16', 'utilities', 1180_00, 'upi', 't', 'Broadband'), //      17
  E('2026-11-17', 'groceries', 420_00, 'cash', 'p', 'Milk'), //            18
  E('2026-11-18', 'transport', 450_00, 'card', 't', 'Uber'), //            19
  E('2026-11-19', 'shopping', 2349_00, 'card', 'a', 'Kitchen items'), //  20
  E('2026-11-20', 'househelp', 1500_00, 'cash', 'a', 'Cleaner'), //       21
  E('2026-11-21', 'eatingout', 640_00, 'cash', 't', 'Chaat'), //           22
  E('2026-11-22', 'groceries', 3105_25, 'card', 'a', 'DMart'), //          23
  E('2026-11-23', 'misc', 99_00, 'upi', 't', 'App subscription'), //       24
  E('2026-11-24', 'transport', 1800_00, 'upi', 't', 'Petrol'), //          25
  E('2026-11-25', 'utilities', 750_00, 'bank', 't', 'Water bill'), //      26
  E('2026-11-26', 'clothes', 1299_00, 'upi', 'a', 'School uniform'), //    27
  E('2026-11-27', 'groceries', 365_50, 'cash', 'a', 'Fruits'), //         28
  E('2026-11-28', 'eatingout', 2300_00, 'card', 't', 'Birthday dinner'), // 29
  E('2026-11-30', 'misc', 500_00, 'cash', 't', 'Courier'), //              30

  // Money in, and money moving between wallets. None of it is spending.
  C('in1', '2026-11-01', 70000_00, 't'),
  C('in2', '2026-11-01', 30000_00, 'a'),
  M('atm1', '2026-11-01', 10000_00, 'a', 'household', 'cash', 'ATM'),
  M('atm2', '2026-11-12', 5000_00, 't', 'household', 'cash', 'ATM'),
  M('res1', '2026-11-15', 20000_00, 't', 'household', 'travel', 'For the Jaipur trip'),
  E('2026-11-18', 'transport', 6500_00, 'card', 't', 'Train tickets to Jaipur', 'travel'), // reserved spending
  M('back1', '2026-11-25', 3000_00, 'a', 'travel', 'household', 'Left over from the trip'),
  M('dep1', '2026-11-29', 1000_00, 'a', 'cash', 'household', 'Cash deposited'),
];
