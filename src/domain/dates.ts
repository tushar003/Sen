import type { ISODate, MonthKey } from './types';

/** IST is UTC+05:30 all year (India has no daylight saving). */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Today's date in IST, as `YYYY-MM-DD`, whatever the device's time zone. */
export function todayIST(now: Date = new Date()): ISODate {
  return new Date(now.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** The calendar month a date falls in: `2026-11-30` → `2026-11`. */
export function monthKey(date: ISODate): MonthKey {
  return date.slice(0, 7);
}

/** Move a month key by n months (n may be negative). */
export function addMonths(month: MonthKey, n: number): MonthKey {
  const [y, m] = month.split('-').map(Number);
  const index = y * 12 + (m - 1) + n;
  const year = Math.floor(index / 12);
  const mon = (index % 12) + 1;
  return `${year}-${String(mon).padStart(2, '0')}`;
}

/** `2026-11` → `November 2026`. */
export function monthLabel(month: MonthKey): string {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

/** True for a real calendar date written `YYYY-MM-DD`. */
export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Move a date by n days. */
export function addDays(date: ISODate, n: number): ISODate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** How a date is shown in lists: "Today", "Yesterday", "5 Nov", or "5 Nov 2025" in another year. */
export function dateLabel(date: ISODate, today: ISODate): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  const day = Number(date.slice(8, 10));
  const mon = MONTH_NAMES[Number(date.slice(5, 7)) - 1].slice(0, 3);
  return date.slice(0, 4) === today.slice(0, 4) ? `${day} ${mon}` : `${day} ${mon} ${date.slice(0, 4)}`;
}

/** Whole days from one date to a later one: 2026-11-21 → 2026-11-30 is 9. */
export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
