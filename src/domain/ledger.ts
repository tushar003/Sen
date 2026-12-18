import { monthKey } from './dates';
import { sumPaise } from './money';
import type { Entry, Expense, ISODate, Member, MonthKey, Paise } from './types';

export function isExpense(e: Entry): e is Expense {
  return e.kind === 'expense';
}

/**
 * Expenses dated in the given IST calendar month, optionally only one member's.
 * ATM withdrawals and transfers are never spending, so they are never included.
 */
export function expensesInMonth(
  entries: readonly Entry[],
  month: MonthKey,
  memberId?: string,
): Expense[] {
  return entries.filter(
    (e): e is Expense =>
      isExpense(e) && monthKey(e.date) === month && (memberId === undefined || e.by === memberId),
  );
}

/** Total spending in a month (expenses only). */
export function monthTotal(entries: readonly Entry[], month: MonthKey, memberId?: string): Paise {
  return sumPaise(expensesInMonth(entries, month, memberId));
}

export interface Total {
  id: string;
  total: Paise;
  count: number;
}

function totalsBy(expenses: readonly Expense[], key: (e: Expense) => string): Total[] {
  const map = new Map<string, Total>();
  for (const e of expenses) {
    const id = key(e);
    const t = map.get(id) ?? { id, total: 0, count: 0 };
    t.total += e.amount;
    t.count += 1;
    map.set(id, t);
  }
  // Largest first; ties keep first-seen order (Array.prototype.sort is stable).
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/** Spending per category id in a month, largest first. Categories with no spending are left out. */
export function totalsByCategory(
  entries: readonly Entry[],
  month: MonthKey,
  memberId?: string,
): Total[] {
  return totalsBy(expensesInMonth(entries, month, memberId), (e) => e.cat);
}

/** Spending per paying member id in a month, largest first. Members with no spending are left out. */
export function totalsByPerson(entries: readonly Entry[], month: MonthKey): Total[] {
  return totalsBy(expensesInMonth(entries, month), (e) => e.by);
}

/**
 * A member's Cash wallet balance: ATM withdrawals − cash expenses − cash handed to
 * others + cash received from others. It starts at ₹0 and may go negative.
 * Pass `upTo` to get the balance at the end of that date (inclusive).
 */
export function cashWallet(entries: readonly Entry[], memberId: string, upTo?: ISODate): Paise {
  let balance = 0;
  for (const e of entries) {
    if (upTo !== undefined && e.date > upTo) continue;
    switch (e.kind) {
      case 'atm':
        if (e.by === memberId) balance += e.amount;
        break;
      case 'expense':
        if (e.mode === 'cash' && e.by === memberId) balance -= e.amount;
        break;
      case 'transfer':
        if (e.tkind === 'member' && e.mode === 'cash') {
          if (e.by === memberId) balance -= e.amount;
          if (e.to === memberId) balance += e.amount;
        }
        break;
    }
  }
  return balance;
}

/** Cash wallet balance of every member, in member order. */
export function cashWallets(
  entries: readonly Entry[],
  members: readonly Member[],
  upTo?: ISODate,
): { id: string; balance: Paise }[] {
  return members.map((m) => ({ id: m.id, balance: cashWallet(entries, m.id, upTo) }));
}

/** Newest entries first (by date, then by when they were added), at most `limit`. */
export function recentEntries(entries: readonly Entry[], limit = 10): Entry[] {
  return [...entries]
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
    .slice(0, limit);
}
