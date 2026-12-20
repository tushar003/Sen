import { draftFromEntry, draftToEntry } from './entryDraft';
import { MAX_PAISE } from './money';
import { PAYMENT_MODES, type AppState, type Entry, type Household, type ISODate, type PaymentMode } from './types';

export const MAX_NOTE_LENGTH = 200;

export type ValidationResult = { ok: true; entry: Entry } | { ok: false; error: string };

const isString = (v: unknown): v is string => typeof v === 'string';

/**
 * Check an entry that arrived from outside (e.g. over the network) against a
 * household. Uses the same rules as the add/edit form, so a server and the
 * phone can never disagree about what a valid entry is. Returns a clean copy
 * with only the known fields.
 */
export function validateEntry(raw: unknown, household: Household, today: ISODate): ValidationResult {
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
  if (!isString(e.date) || !isString(e.by)) return bad('That entry is missing a date or who paid.');
  if (e.note !== undefined && !isString(e.note)) return bad('The note must be text.');
  if (isString(e.note) && e.note.length > MAX_NOTE_LENGTH) {
    return bad(`The note is too long (${MAX_NOTE_LENGTH} characters at most).`);
  }

  const modeOk = (m: unknown) => isString(m) && (PAYMENT_MODES as readonly string[]).includes(m);
  let shaped: Entry;
  const base = { id: e.id, createdAt: e.createdAt, amount: e.amount, date: e.date, by: e.by, note: e.note as string | undefined };
  if (e.kind === 'expense') {
    if (!isString(e.cat)) return bad('Pick a category.');
    if (!modeOk(e.mode)) return bad('Pick how it was paid.');
    shaped = { ...base, kind: 'expense', cat: e.cat, mode: e.mode as PaymentMode };
  } else if (e.kind === 'atm') {
    shaped = { ...base, kind: 'atm' };
  } else if (e.kind === 'transfer' && e.tkind === 'card') {
    shaped = { ...base, kind: 'transfer', tkind: 'card' };
  } else if (e.kind === 'transfer' && e.tkind === 'member') {
    if (!isString(e.to)) return bad('Pick who received the money.');
    if (!modeOk(e.mode)) return bad('Pick how the money was given.');
    shaped = { ...base, kind: 'transfer', tkind: 'member', to: e.to, mode: e.mode as PaymentMode };
  } else {
    return bad('Unknown kind of entry.');
  }

  // Run the form's own rules: date, future date, member and category checks.
  const state: AppState = { v: 1, household, me: shaped.by, lastMode: 'upi', entries: [] };
  return draftToEntry(draftFromEntry(shaped, state), state, today, { id: shaped.id, createdAt: shaped.createdAt });
}
