import { addMonths, daysBetween } from './dates';
import { contributionWallet, lastDay, monthSummary, type Total } from './ledger';
import type { Entry, ISODate, MonthKey, Paise, Wallet } from './types';

/** Days left in the month, today included: 31 on 1 January, 1 on the last day. */
export function daysLeftIncludingToday(today: ISODate, month: MonthKey): number {
  return Math.max(0, daysBetween(today, lastDay(month)) + 1);
}

/**
 * What can be spent per day for the rest of the month, today included, in
 * paise, rounded down so the days never add up to more than is left. 0 when
 * nothing is left.
 */
export function perDay(left: Paise, today: ISODate, month: MonthKey): Paise {
  const days = daysLeftIncludingToday(today, month);
  if (left <= 0 || days <= 0) return 0;
  return Math.floor(left / days);
}

/**
 * This month's spending (Bank & UPI and Cash, as on Home) minus last month's,
 * in paise: negative means less than last month. null when last month had no spending.
 */
export function compareToPreviousMonth(entries: readonly Entry[], wallets: readonly Wallet[], month: MonthKey): Paise | null {
  const before = monthSummary(entries, wallets, addMonths(month, -1)).spent;
  if (before === 0) return null;
  return monthSummary(entries, wallets, month).spent - before;
}

/** Money in per member in a period that went into one wallet (Household or Cash), largest first. */
export function moneyInByMember(entries: readonly Entry[], period: string, walletId: string): Total[] {
  const map = new Map<string, Total>();
  for (const e of entries) {
    if (e.kind !== 'contribution' || !e.date.startsWith(period) || contributionWallet(e) !== walletId) continue;
    const t = map.get(e.by) ?? { id: e.by, total: 0, count: 0 };
    t.total += e.amount;
    t.count += 1;
    map.set(e.by, t);
  }
  return [...map.values()].sort((a, b) => b.total - a.total);
}
