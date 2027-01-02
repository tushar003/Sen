import { addDays, parseDateText } from './dates';
import { parsePaise } from './money';
import type { ISODate, Paise, PaymentMode } from './types';
import { MAX_NOTE_LENGTH } from './validate';

/**
 * Sen's typed-list reader: "Tickets - 80 / Coffee - 488 / …" → one spend per
 * line. Pure rules, on the phone, no AI. It never guesses an amount: a line
 * with two numbers gets both as choices, a line with none is left unread.
 */

/** Most spends Sen reads from one message. */
export const MAX_LIST_ITEMS = 30;

export interface ParsedRow {
  /** The line as typed (after splitting), for "I didn't get this line" and Undo. */
  line: string;
  note: string;
  /** Null when the line had two or more numbers: see `amountChoices`. */
  amount: Paise | null;
  amountChoices?: Paise[];
  mode?: PaymentMode;
  date?: ISODate;
}

export interface ParsedList {
  /** A first line that was only a date ("Yesterday", "31 Dec") sets the whole card's date. */
  date?: ISODate;
  rows: ParsedRow[];
  /** Lines with no amount. */
  unread: string[];
  /** More than MAX_LIST_ITEMS spends: nothing is read. */
  tooMany?: true;
}

const MODE_WORDS: Readonly<Record<string, PaymentMode>> = {
  cash: 'cash',
  card: 'card',
  upi: 'upi',
  gpay: 'upi',
  phonepe: 'upi',
  paytm: 'upi',
  bank: 'bank',
};

/**
 * An amount: optional ₹ / rs / rs. / inr, digits with Indian or Western
 * grouping and up to 2 decimals (3 before a "k"), optional k for thousand.
 * Not part of a word ("7up", "covid19").
 */
const AMOUNT = /(?<![\p{L}\p{N}.,])(?:(?:₹|rs\.?|inr)\s*)?(\d[\d,]*(?:\.\d+)?)(k)?(?![\p{L}\p{N}])/giu;

/** 1,25,000 (Indian) and 125,000 (Western) are groupings; "4,88" is not. */
const isGrouped = (s: string) => /^\d{1,2}(,\d{2})*,\d{3}$/.test(s) || /^\d{1,3}(,\d{3})+$/.test(s);

/** One amount token → paise, through parsePaise (strings only, never floats). */
function tokenToPaise(digits: string, k: boolean): Paise | null {
  let s = digits;
  if (s.includes(',')) {
    const [whole, frac] = s.split('.');
    if (!isGrouped(whole)) return null;
    s = whole.replace(/,/g, '') + (frac !== undefined ? `.${frac}` : '');
  }
  if (k) {
    // 1.5k → "1" + "500" → 1500, by moving the decimal point 3 places in the string.
    const [whole, frac = ''] = s.split('.');
    if (frac.length > 3) return null;
    s = (whole + frac.padEnd(3, '0')).replace(/^0+(?=\d)/, '');
  }
  return parsePaise(s);
}

/** Split a message into items: lines, then commas and semicolons that aren't digit grouping. */
function splitItems(text: string): string[] {
  const items: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    // A comma between two digits stays (1,25,000); any other comma or a semicolon splits.
    for (const part of line.split(/;|,(?!\d)|(?<!\d),/)) {
      const cleaned = part.replace(/^\s*(?:[-•*·]|\d{1,2}[.)])\s+/, '').trim();
      if (cleaned) items.push(cleaned);
    }
  }
  return items;
}

const SEPARATORS = /^[\s\-–—:=@]+|[\s\-–—:=@]+$/g;

function cleanNote(raw: string): string {
  const s = raw.replace(/\s+/g, ' ').replace(SEPARATORS, '').replace(/\s+([-–—:=@])\s+/g, ' ').trim();
  const capped = s.slice(0, MAX_NOTE_LENGTH).trim();
  return capped.charAt(0).toUpperCase() + capped.slice(1);
}

/** Read a typed list into spends. `today` is the IST date. */
export function parseSpendList(text: string, today: ISODate): ParsedList {
  const items = splitItems(text);
  let date: ISODate | undefined;
  if (items.length > 0) {
    const first = parseDateText(items[0], today);
    if (first) {
      date = first;
      items.shift();
    }
  }
  if (items.length > MAX_LIST_ITEMS) return { date, rows: [], unread: [], tooMany: true };

  const rows: ParsedRow[] = [];
  const unread: string[] = [];
  for (const line of items) {
    const amounts: Paise[] = [];
    let rest = line.replace(AMOUNT, (match, digits: string, k: string | undefined) => {
      const paise = tokenToPaise(digits, Boolean(k));
      if (paise === null) return match;
      amounts.push(paise);
      return ' ';
    });
    let mode: PaymentMode | undefined;
    let rowDate: ISODate | undefined;
    rest = rest.replace(/[\p{L}]+/gu, (word) => {
      const w = word.toLowerCase();
      if (MODE_WORDS[w] && !mode) {
        mode = MODE_WORDS[w];
        return ' ';
      }
      if ((w === 'today' || w === 'yesterday') && !rowDate) {
        rowDate = w === 'today' ? today : addDays(today, -1);
        return ' ';
      }
      return word;
    });
    if (amounts.length === 0) {
      unread.push(line);
      continue;
    }
    const row: ParsedRow = { line, note: cleanNote(rest), amount: amounts.length === 1 ? amounts[0] : null };
    if (amounts.length > 1) row.amountChoices = amounts;
    if (mode) row.mode = mode;
    if (rowDate) row.date = rowDate;
    rows.push(row);
  }
  return { ...(date ? { date } : {}), rows, unread };
}
