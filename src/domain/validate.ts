import { draftFromEntry, draftToEntry } from './entryDraft';
import { MAX_PAISE } from './money';
import { CASH_WALLET, PAYMENT_MODES, type AppState, type Entry, type Household, type ISODate, type PaymentMode } from './types';

export const MAX_NOTE_LENGTH = 200;

export type ValidationResult = { ok: true; entry: Entry } | { ok: false; error: string };

const isString = (v: unknown): v is string => typeof v === 'string';

/**
 * Check an entry that arrived from outside (e.g. over the network) against a
 * household and its current entries. Uses the same rules as the add/edit
 * form, so a server and the phone can never disagree about what a valid entry
 * is. Returns a clean copy with only the known fields.
 */
export function validateEntry(
  raw: unknown,
  household: Household,
  entries: readonly Entry[],
  today: ISODate,
): ValidationResult {
  const bad = (error: string): ValidationResult => ({ ok: false, error });
  if (typeof raw !== 'object' || raw === null) return bad('That entry is not readable.');
  const e = raw as Record<string, unknown>;

  if (!isString(e.id) || e.id.length < 1 || e.id.length > 64) return bad('That entry has no id.');
  if (typeof e.createdAt !== 'number' || !Number.isSafeInteger(e.createdAt) || e.createdAt < 0) {
    return bad('That entry has no time.');
  }
  if (typeof e.amount !== 'number' || !Number.isSafeInteger(e.amount) || e.amount <= 0 || e.amount > MAX_PAISE) {
    return bad('The amount must be a whole number of paise above zero.');
  }
  if (!isString(e.date) || !isString(e.by)) return bad('That entry is missing a date or who it was.');
  if (e.note !== undefined && !isString(e.note)) return bad('The note must be text.');
  if (isString(e.note) && e.note.length > MAX_NOTE_LENGTH) {
    return bad(`The note is too long (${MAX_NOTE_LENGTH} characters at most).`);
  }

  let shaped: Entry;
  const base = { id: e.id, createdAt: e.createdAt, amount: e.amount, date: e.date, by: e.by, note: e.note as string | undefined };
  if (e.kind === 'expense') {
    if (!isString(e.cat)) return bad('Pick a category.');
    if (!isString(e.mode) || !(PAYMENT_MODES as readonly string[]).includes(e.mode)) return bad('Pick how it was paid.');
    if (!isString(e.from)) return bad('Pick where it was paid from.');
    shaped = { ...base, kind: 'expense', cat: e.cat, mode: e.mode as PaymentMode, from: e.from };
  } else if (e.kind === 'contribution') {
    if (e.to !== undefined && e.to !== CASH_WALLET) return bad('Money in goes to Bank & UPI or Cash.');
    shaped = { ...base, kind: 'contribution', ...(e.to === CASH_WALLET ? { to: CASH_WALLET } : {}) };
  } else if (e.kind === 'move') {
    if (!isString(e.from) || !isString(e.to)) return bad('Pick where the money moves from and to.');
    shaped = { ...base, kind: 'move', from: e.from, to: e.to };
  } else {
    return bad('Unknown kind of entry.');
  }

  // Run the form's own rules: date, member, category, wallet and balance checks.
  const state: AppState = { v: 1, household, me: shaped.by, lastMode: 'upi', entries: [...entries] };
  return draftToEntry(draftFromEntry(shaped, state), state, today, { id: shaped.id, createdAt: shaped.createdAt });
}
