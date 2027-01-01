import { addDays, addMonths, monthKey } from './dates';
import { sumPaise } from './money';
import {
  CASH_WALLET,
  HOUSEHOLD_WALLET,
  type Contribution,
  type Entry,
  type Expense,
  type ISODate,
  type MonthKey,
  type Paise,
  type Wallet,
} from './types';

/**
 * A period is a month (`2026-11`) or a single day (`2026-11-05`). An entry is
 * in it when its date starts with it.
 */
export type Period = MonthKey | ISODate;

const inPeriod = (date: ISODate, period: Period) => date.startsWith(period);

export function isExpense(e: Entry): e is Expense {
  return e.kind === 'expense';
}

/** Household and Cash: the money for daily life. Every other wallet is reserved. */
export function isEveryday(walletId: string): boolean {
  return walletId === HOUSEHOLD_WALLET || walletId === CASH_WALLET;
}

/**
 * Which spending to count. Everyday is what Household and Cash paid for (the
 * home screen's "Spent this month"); reserved is what Travel and the like paid for.
 */
export type SpendScope = 'all' | 'everyday' | 'reserved';

const inScope = (e: Expense, scope: SpendScope) =>
  scope === 'all' || (scope === 'everyday') === isEveryday(e.from);

/** Expenses in a period, optionally only one member's. Contributions and moves are never spending. */
export function expensesIn(
  entries: readonly Entry[],
  period: Period,
  scope: SpendScope = 'all',
  memberId?: string,
): Expense[] {
  return entries.filter(
    (e): e is Expense =>
      isExpense(e) && inPeriod(e.date, period) && inScope(e, scope) && (memberId === undefined || e.by === memberId),
  );
}

/** Total spending in a period. */
export function spent(entries: readonly Entry[], period: Period, scope: SpendScope = 'all', memberId?: string): Paise {
  return sumPaise(expensesIn(entries, period, scope, memberId));
}

export interface Total {
  id: string;
  total: Paise;
  count: number;
}

function totalsBy<T extends { amount: Paise }>(items: readonly T[], key: (e: T) => string): Total[] {
  const map = new Map<string, Total>();
  for (const e of items) {
    const id = key(e);
    const t = map.get(id) ?? { id, total: 0, count: 0 };
    t.total += e.amount;
    t.count += 1;
    map.set(id, t);
  }
  // Largest first; ties keep first-seen order (Array.prototype.sort is stable).
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/** Spending per category id in a period, largest first. Categories with no spending are left out. */
export function totalsByCategory(
  entries: readonly Entry[],
  period: Period,
  scope: SpendScope = 'all',
  memberId?: string,
): Total[] {
  return totalsBy(expensesIn(entries, period, scope, memberId), (e) => e.cat);
}

/** Spending per paying member id in a period, largest first. */
export function totalsByPerson(entries: readonly Entry[], period: Period, scope: SpendScope = 'all'): Total[] {
  return totalsBy(expensesIn(entries, period, scope), (e) => e.by);
}

/** Money in (into Household or Cash) per member in a period, largest first. */
export function contributionsByMember(entries: readonly Entry[], period: Period): Total[] {
  return totalsBy(
    entries.filter((e) => e.kind === 'contribution' && inPeriod(e.date, period)),
    (e) => e.by,
  );
}

/** The wallet money in goes to: Cash when `to` says so, otherwise Household. */
export function contributionWallet(e: Contribution): string {
  return e.to === CASH_WALLET ? CASH_WALLET : HOUSEHOLD_WALLET;
}

/** How an entry changes one wallet's balance. */
export function walletDelta(e: Entry, walletId: string): Paise {
  switch (e.kind) {
    case 'contribution':
      return walletId === contributionWallet(e) ? e.amount : 0;
    case 'expense':
      return e.from === walletId ? -e.amount : 0;
    case 'move':
      return (e.to === walletId ? e.amount : 0) - (e.from === walletId ? e.amount : 0);
  }
}

/**
 * A wallet's balance: everything ever put in minus everything taken out. It
 * may be negative when expenses ran past it. Pass `upTo` for the balance at
 * the end of that date (inclusive), and `exceptId` to leave one entry out
 * (the one being edited).
 */
export function walletBalance(
  entries: readonly Entry[],
  walletId: string,
  upTo?: ISODate,
  exceptId?: string,
): Paise {
  let balance = 0;
  for (const e of entries) {
    if ((upTo !== undefined && e.date > upTo) || e.id === exceptId) continue;
    balance += walletDelta(e, walletId);
  }
  return balance;
}

/** Balance of every wallet, in wallet order. */
export function walletBalances(
  entries: readonly Entry[],
  wallets: readonly Wallet[],
  upTo?: ISODate,
): { id: string; balance: Paise }[] {
  return wallets.map((w) => ({ id: w.id, balance: walletBalance(entries, w.id, upTo) }));
}

/**
 * For a move (or ATM withdrawal, or deposit): how much its source wallet holds
 * at the end of the move's date, without the move itself. A move may not take
 * a wallet below ₹0; expenses may, and later ones can still push it negative.
 */
export function availableToMove(entries: readonly Entry[], from: string, date: ISODate, exceptId?: string): Paise {
  return walletBalance(entries, from, date, exceptId);
}

/** The last day of a month: `2026-11` → `2026-11-30`. */
export function lastDay(month: MonthKey): ISODate {
  return addDays(`${addMonths(month, 1)}-01`, -1);
}

/** The last day of the month before: `2026-11` → `2026-10-31`. */
const dayBefore = (month: MonthKey): ISODate => addDays(`${month}-01`, -1);

export interface WalletMonth {
  id: string;
  /** Balance carried over from the end of last month. */
  opening: Paise;
  /** Members' money in (Household, or Cash for money in as cash). */
  contributed: Paise;
  spent: Paise;
  /** Money moved in, per wallet it came from. */
  movedIn: Total[];
  /** Money moved out, per wallet it went to. */
  movedOut: Total[];
  /** Balance at the end of the month. It becomes next month's opening. */
  closing: Paise;
}

/** One wallet's month: its opening, everything that went in and out, and its closing. */
export function walletMonth(entries: readonly Entry[], walletId: string, month: MonthKey): WalletMonth {
  const during = entries.filter((e) => monthKey(e.date) === month);
  const moves = during.filter((e) => e.kind === 'move');
  return {
    id: walletId,
    opening: walletBalance(entries, walletId, dayBefore(month)),
    contributed: sumPaise(during.filter((e) => e.kind === 'contribution' && contributionWallet(e) === walletId)),
    spent: sumPaise(during.filter((e) => e.kind === 'expense' && e.from === walletId)),
    movedIn: totalsBy(moves.filter((m) => m.to === walletId), (m) => m.from),
    movedOut: totalsBy(moves.filter((m) => m.from === walletId), (m) => m.to),
    closing: walletBalance(entries, walletId, lastDay(month)),
  };
}

/** Green while plenty is left, amber at 40% or less, red at 20% or less; empty before any money came in. */
export type RemainingLevel = 'green' | 'amber' | 'red' | 'empty';

export const AMBER_AT = 0.4;
export const RED_AT = 0.2;

export function remainingLevel(remaining: Paise, available: Paise): { ratio: number | null; level: RemainingLevel } {
  if (available <= 0) return { ratio: null, level: remaining < 0 ? 'red' : 'empty' };
  const ratio = remaining / available;
  const level = ratio <= RED_AT ? 'red' : ratio <= AMBER_AT ? 'amber' : 'green';
  return { ratio, level };
}

export interface MonthSummary {
  month: MonthKey;
  wallets: WalletMonth[];
  contributions: Total[];
  /** Household + Cash at the start of the month. */
  opening: Paise;
  /**
   * Everything available for daily life this month: the opening, the
   * contributions, and money moved back into Household or Cash from reserved
   * wallets. The 40% and 20% levels are measured against it.
   */
  available: Paise;
  /** Spending from Household and Cash: the home screen's "Spent this month". */
  spent: Paise;
  /** Spending from reserved wallets, kept out of `spent`. */
  reservedSpent: Paise;
  /** Household + Cash at the end of the month (today, for the current month). */
  remaining: Paise;
  /** remaining ÷ available, or null when nothing was available. */
  ratio: number | null;
  level: RemainingLevel;
}

/** The month's statement: every wallet, plus the home screen's Remaining and Spent. */
export function monthSummary(entries: readonly Entry[], wallets: readonly Wallet[], month: MonthKey): MonthSummary {
  const perWallet = wallets.map((w) => walletMonth(entries, w.id, month));
  const everyday = perWallet.filter((w) => isEveryday(w.id));
  const sum = (f: (w: WalletMonth) => Paise) => everyday.reduce((t, w) => t + f(w), 0);
  const opening = sum((w) => w.opening);
  // Moves between Household and Cash are money changing pockets, so only moves from reserved wallets count.
  const fromReserved = sum((w) => w.movedIn.filter((m) => !isEveryday(m.id)).reduce((t, m) => t + m.total, 0));
  const available = opening + sum((w) => w.contributed) + fromReserved;
  const remaining = sum((w) => w.closing);
  return {
    month,
    wallets: perWallet,
    contributions: contributionsByMember(entries, month),
    opening,
    available,
    spent: spent(entries, month, 'everyday'),
    reservedSpent: spent(entries, month, 'reserved'),
    remaining,
    ...remainingLevel(remaining, available),
  };
}

export interface Bar {
  period: Period;
  everyday: Paise;
  reserved: Paise;
}

const bar = (entries: readonly Entry[], period: Period): Bar => ({
  period,
  everyday: spent(entries, period, 'everyday'),
  reserved: spent(entries, period, 'reserved'),
});

/** One bar per month, oldest first, ending with `lastMonth`. */
export function monthlyBars(entries: readonly Entry[], lastMonth: MonthKey, count = 12): Bar[] {
  return Array.from({ length: count }, (_, i) => bar(entries, addMonths(lastMonth, i - count + 1)));
}

/** One bar per day of the month, the 1st first. */
export function dailyBars(entries: readonly Entry[], month: MonthKey): Bar[] {
  const days = Number(lastDay(month).slice(8, 10));
  return Array.from({ length: days }, (_, i) => bar(entries, `${month}-${String(i + 1).padStart(2, '0')}`));
}

/**
 * The dashed average line: average everyday spending per bar, rounded to the
 * paisa. Bars before the household's first entry don't count, nor bars after
 * `last` (e.g. days still to come this month).
 */
export function averageEveryday(bars: readonly Bar[], entries: readonly Entry[], last?: Period): Paise {
  let first: ISODate | null = null;
  for (const e of entries) if (first === null || e.date < first) first = e.date;
  if (first === null) return 0;
  const start = first;
  const counted = bars.filter(
    (b) => b.period >= start.slice(0, b.period.length) && (last === undefined || b.period <= last),
  );
  return counted.length ? Math.round(counted.reduce((t, b) => t + b.everyday, 0) / counted.length) : 0;
}

/** Newest entries first (by date, then by when they were added), at most `limit`. */
export function recentEntries(entries: readonly Entry[], limit = 10): Entry[] {
  return [...entries]
    .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))
    .slice(0, limit);
}

/** What the history list can be narrowed to. Every filter is optional. */
export interface EntryFilter {
  period: Period;
  /** Entries that touched this wallet: paid from it, moved in or out, or contributed (Household). */
  wallet?: string;
  /** Only expenses in this category. */
  cat?: string;
  /** Who paid, contributed or moved the money. */
  member?: string;
}

const touches = (e: Entry, walletId: string) => walletDelta(e, walletId) !== 0;

export function filterEntries(entries: readonly Entry[], f: EntryFilter): Entry[] {
  return entries.filter(
    (e) =>
      inPeriod(e.date, f.period) &&
      (f.wallet === undefined || touches(e, f.wallet)) &&
      (f.cat === undefined || (e.kind === 'expense' && e.cat === f.cat)) &&
      (f.member === undefined || e.by === f.member),
  );
}

export interface Day {
  date: ISODate;
  /** Newest first, as in recentEntries. */
  entries: Entry[];
  /** Spending on the day among these entries (reserved wallets included). */
  spent: Paise;
}

/** Entries grouped by date, newest day first. */
export function groupByDay(entries: readonly Entry[]): Day[] {
  const days = new Map<ISODate, Day>();
  for (const e of recentEntries(entries, Infinity)) {
    const day = days.get(e.date) ?? { date: e.date, entries: [], spent: 0 };
    day.entries.push(e);
    if (e.kind === 'expense') day.spent += e.amount;
    days.set(e.date, day);
  }
  return [...days.values()];
}

/** The id `topWithOther` gives the folded tail. */
export const OTHER = 'other';

/**
 * The largest `n` totals, then everything else folded into one `OTHER`
 * total (left out when there is nothing to fold). For the pie chart.
 */
export function topWithOther(totals: readonly Total[], n: number): Total[] {
  if (totals.length <= n + 1) return [...totals];
  const rest = totals.slice(n);
  return [
    ...totals.slice(0, n),
    { id: OTHER, total: rest.reduce((t, x) => t + x.total, 0), count: rest.reduce((t, x) => t + x.count, 0) },
  ];
}
