import { parseDateText } from './dates';
import { MAX_PAISE, parsePaise } from './money';
import type { ISODate, Paise, PaymentMode } from './types';

/**
 * Turning what the model read off a payment screenshot into something Sen can
 * propose. The model only transcribes what is printed; every number is parsed
 * here, by rules, into paise. The payer's name and account are never asked for
 * and never returned.
 */

/** What the model is asked to fill in (strict JSON schema in server/openai.ts). */
export interface ReceiptReading {
  status: 'success' | 'failed' | 'pending' | 'not_a_payment';
  direction: 'paid' | 'received' | 'unknown';
  /** Separate payments visible (a transaction list shows several). */
  paymentCount: number;
  /** The paid amount exactly as printed in digits, e.g. "₹15,600". */
  amountDigits: string | null;
  /** The amount in words if printed, e.g. "Fifteen Thousand Six Hundred Rupees". */
  amountWords: string | null;
  /** How many different rupee amounts the screen shows for this payment. */
  amountCount: number;
  payee: string | null;
  upiId: string | null;
  /** The date as printed, e.g. "24 Dec, 11:40 AM". */
  dateText: string | null;
  method: 'upi' | 'card' | 'bank' | 'unknown';
}

export interface PaymentProposal {
  kind: 'payment';
  amount: Paise;
  /** The amount in words disagreed, or the screen showed more than one amount: shown amber. */
  amountCheck: boolean;
  payee: string;
  date: ISODate;
  /** No date could be read; today was used. */
  dateCheck: boolean;
  mode: PaymentMode;
  /** The payment method wasn't clear; UPI was used. */
  modeCheck: boolean;
}

export interface NoAmountProposal extends Omit<PaymentProposal, 'kind' | 'amount' | 'amountCheck'> {
  kind: 'no_amount';
}

/**
 * What the server answers for a screenshot (always HTTP 200). `unreadable`: the
 * model answered but nothing usable came back. `error`: OpenAI itself failed
 * (an error status, the network, or the server's timeout), so the picture isn't to blame.
 */
export type ReadResult =
  | PaymentProposal
  | NoAmountProposal
  | { kind: 'failed' | 'pending' | 'received' | 'not_payment' | 'multiple' | 'unavailable' | 'unreadable' | 'error' };

export type ReadKind = ReadResult['kind'];

// ---------- amount in words ----------

const SMALL: Readonly<Record<string, number>> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES: Readonly<Record<string, number>> = {
  thousand: 1_000, lakh: 1_00_000, lakhs: 1_00_000, lac: 1_00_000, lacs: 1_00_000, crore: 1_00_00_000, crores: 1_00_00_000,
};

/** "Twelve Thousand Four Hundred Seventy Five" → 12475; null for anything it doesn't know. */
function wordsToNumber(words: string[]): number | null {
  let total = 0;
  let current = 0;
  let seen = false;
  for (const w of words) {
    if (w === 'and') continue;
    if (w in SMALL) {
      current += SMALL[w];
      seen = true;
    } else if (w === 'hundred') {
      current = (current || 1) * 100;
      seen = true;
    } else if (w in SCALES) {
      total += (current || 1) * SCALES[w];
      current = 0;
      seen = true;
    } else {
      return null;
    }
  }
  return seen ? total + current : null;
}

/**
 * An amount written in English words, Indian style (lakh, crore), with an
 * optional "and … paise" → paise. Null when it can't be read.
 */
export function wordsToPaise(text: string): Paise | null {
  const words = text
    .toLowerCase()
    .replace(/-/g, ' ')
    .split(/[^a-z]+/)
    .filter((w) => w && !['only', 'inr', 'rs', 'indian'].includes(w));
  const r = words.findIndex((w) => w === 'rupees' || w === 'rupee');
  const p = words.findIndex((w) => w === 'paise' || w === 'paisa');
  let rupeeWords = words;
  let paiseWords: string[] = [];
  if (r >= 0) {
    rupeeWords = words.slice(0, r);
    paiseWords = words.slice(r + 1).filter((w) => w !== 'paise' && w !== 'paisa');
  } else if (p >= 0) {
    rupeeWords = [];
    paiseWords = words.filter((w) => w !== 'paise' && w !== 'paisa');
  }
  const rupees = rupeeWords.length ? wordsToNumber(rupeeWords) : 0;
  const paise = paiseWords.filter((w) => w !== 'and').length ? wordsToNumber(paiseWords) : 0;
  if (rupees === null || paise === null || paise > 99) return null;
  const total = rupees * 100 + paise;
  return Number.isSafeInteger(total) && total <= MAX_PAISE ? total : null;
}

// ---------- payee ----------

/** Short names kept in capitals: "Vfs" → "VFS". */
const ACRONYMS = new Set([
  'vfs', 'lic', 'irctc', 'bses', 'bescom', 'msedcl', 'tpddl', 'kfc', 'ccd', 'bsnl', 'mtnl', 'acs', 'atm', 'upi', 'dth', 'ac',
]);
export const MAX_PAYEE_LENGTH = 40;

/**
 * A payee as printed → a short note: title case, "Private Limited" / "Pvt Ltd"
 * and a cut-off "Privat…" dropped, at most 40 characters.
 */
export function cleanPayee(raw: string): string {
  let s = raw.replace(/\s+/g, ' ').trim();
  const truncated = /(…|\.\.\.)$/.test(s);
  s = s.replace(/(…|\.\.\.)$/, '').trim();
  s = s.replace(/\b(?:private|pvt\.?)\s*(?:limited|ltd\.?)?\.?$/i, '').trim();
  s = s.replace(/\b(?:limited|ltd\.?)$/i, '').trim();
  if (truncated) {
    // "Atlas Visa Services Privat…": drop a last word cut short if it starts "Private" / "Limited".
    const words = s.split(' ');
    const last = (words[words.length - 1] ?? '').toLowerCase();
    if (words.length > 1 && last.length >= 2 && ['private', 'pvt', 'limited', 'ltd'].some((w) => w.startsWith(last))) words.pop();
    s = words.join(' ');
  }
  s = s
    .split(' ')
    .map((w) => {
      const lower = w.toLowerCase();
      if (ACRONYMS.has(lower.replace(/[^a-z]/g, ''))) return w.toUpperCase();
      return /[a-z]/i.test(w) ? lower.charAt(0).toUpperCase() + lower.slice(1) : w;
    })
    .join(' ')
    .replace(/[\s,.-]+$/, '');
  return s.slice(0, MAX_PAYEE_LENGTH).trim();
}

// ---------- the proposal ----------

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** The printed digits → paise: "₹15,600", "Rs. 15,600.00", "INR 15600". */
function digitsToPaise(s: string): Paise | null {
  const cleaned = s.replace(/^\s*(?:₹|rs\.?|inr)\s*/i, '').replace(/\s/g, '');
  if (!/^\d[\d,]*(\.\d{1,2})?$/.test(cleaned)) return null;
  return parsePaise(cleaned);
}

/**
 * What the model read → what Sen proposes. `today` is the IST date, for a
 * printed date without a year (the latest such date that isn't after today).
 */
export function toProposal(raw: unknown, today: ISODate): ReadResult {
  if (!isObject(raw)) return { kind: 'unreadable' };
  const status = raw.status;
  if (status === 'not_a_payment') return { kind: 'not_payment' };
  if (status === 'failed') return { kind: 'failed' };
  if (status === 'pending') return { kind: 'pending' };
  if (status !== 'success') return { kind: 'unreadable' };
  if (raw.direction === 'received') return { kind: 'received' };
  if (typeof raw.paymentCount === 'number' && raw.paymentCount > 1) return { kind: 'multiple' };

  const payeeText = text(raw.payee);
  const payee = payeeText ? cleanPayee(payeeText) : '';
  const dateText = text(raw.dateText);
  const parsedDate = dateText ? parseDateText(dateText, today) : null;
  const upi = raw.method === 'upi' || text(raw.upiId) !== null;
  const mode: PaymentMode = upi ? 'upi' : raw.method === 'card' ? 'card' : 'upi';
  const common = { payee, date: parsedDate ?? today, dateCheck: parsedDate === null, mode, modeCheck: !upi && raw.method !== 'card' };

  const digits = text(raw.amountDigits);
  const amount = digits ? digitsToPaise(digits) : null;
  if (amount === null || amount === 0) return { kind: 'no_amount', ...common };

  const words = text(raw.amountWords);
  const fromWords = words ? wordsToPaise(words) : null;
  const amountCheck = (fromWords !== null && fromWords !== amount) || (typeof raw.amountCount === 'number' && raw.amountCount > 1);
  return { kind: 'payment', amount, amountCheck, ...common };
}
