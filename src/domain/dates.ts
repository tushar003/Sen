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

const MONTH_INDEX: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

/** A month name or its first 3–4 letters ("Dec", "december", "Sept") → 1–12, or null. */
export function monthNumber(word: string): number | null {
  const w = word.toLowerCase().replace(/\.$/, '');
  if (w.length < 3) return null;
  const key = w.startsWith('sept') ? 'sept' : w.slice(0, 3);
  const n = MONTH_INDEX[key];
  if (!n) return null;
  // The whole word must be a prefix of the month's full name: "decx" is not December.
  return MONTH_NAMES[n - 1].toLowerCase().startsWith(w) || (key === 'sept' && 'september'.startsWith(w)) ? n : null;
}

/**
 * A day and month with no year, e.g. "31 Dec": the latest such date that isn't
 * after `today` (so "31 Dec" on 2 Jan 2027 is 2026-12-31). Null if the day doesn't exist.
 */
export function latestDayMonth(day: number, month: number, today: ISODate): ISODate | null {
  const year = Number(today.slice(0, 4));
  for (const y of [year, year - 1, year - 2, year - 3, year - 4]) {
    const iso = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    if (isISODate(iso) && iso <= today) return iso;
  }
  return null;
}

/**
 * A date written by a person or printed on a receipt, in IST terms: "yesterday",
 * "today", "31 Dec", "Dec 31", "31 December 2026", "31/12", "31-12-2026",
 * "2026-12-31". A time after it ("26 Dec, 12:14 PM") is ignored. Without a
 * year it is the latest such date not after today. Null when not a date.
 */
export function parseDateText(text: string, today: ISODate): ISODate | null {
  const t = text.trim().toLowerCase().replace(/[,.:]+$/, '').trim();
  if (t === 'today') return today;
  if (t === 'yesterday') return addDays(today, -1);
  const withYear = (y: string | undefined, m: number, d: number): ISODate | null => {
    if (!y) return latestDayMonth(d, m, today);
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    const iso = `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return isISODate(iso) ? iso : null;
  };
  // Drop a trailing time: "26 dec, 12:14 pm" → "26 dec".
  const s = t.replace(/[,|]?\s*\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\s*$/, '').replace(/[,]+$/, '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return isISODate(s) ? s : null;
  m = /^(\d{1,2})(?:st|nd|rd|th)?\s*[- ]?\s*([a-z]+)\.?,?\s*(\d{4}|\d{2})?$/.exec(s);
  if (m) {
    const mon = monthNumber(m[2]);
    return mon ? withYear(m[3], mon, Number(m[1])) : null;
  }
  m = /^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})?$/.exec(s);
  if (m) {
    const mon = monthNumber(m[1]);
    return mon ? withYear(m[3], mon, Number(m[2])) : null;
  }
  // Indian order: day first.
  m = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d{2}))?$/.exec(s);
  if (m) {
    const mon = Number(m[2]);
    return mon >= 1 && mon <= 12 ? withYear(m[3], mon, Number(m[1])) : null;
  }
  return null;
}
