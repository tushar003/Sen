import { daysBetween } from './dates';
import type { Entry, Expense, ISODate, Paise } from './types';

/** How many days apart two spends of the same amount can be and still look like one. */
export const DUPLICATE_DAYS = 2;

export interface DuplicateCandidate {
  amount: Paise;
  date: ISODate;
}

/**
 * A spend that may already be in Sen: an expense with the same amount whose
 * date is within ±2 days, among the saved entries first, then `otherRows`
 * (other spends in the same card). Money in and moves are never matched.
 */
export function possibleDuplicate<R extends DuplicateCandidate>(
  row: DuplicateCandidate,
  entries: readonly Entry[],
  otherRows: readonly R[] = [],
): Expense | R | null {
  const near = (date: ISODate) => Math.abs(daysBetween(date, row.date)) <= DUPLICATE_DAYS;
  const saved = entries.find((e): e is Expense => e.kind === 'expense' && e.amount === row.amount && near(e.date));
  if (saved) return saved;
  return otherRows.find((r) => r.amount === row.amount && near(r.date)) ?? null;
}
