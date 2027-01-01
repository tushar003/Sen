import { isISODate } from './dates';
import { walletName } from './household';
import { availableToMove } from './ledger';
import { formatINR, paiseToInput, parsePaise } from './money';
import { CASH_WALLET, HOUSEHOLD_WALLET, type AppState, type Entry, type ISODate, type PaymentMode } from './types';

export type EntryKind = Entry['kind'];

/** What the add/edit screen is holding while the user fills it in. */
export interface EntryDraft {
  kind: EntryKind;
  /** The amount box's text, e.g. "2840.50". */
  amount: string;
  cat: string | null;
  mode: PaymentMode;
  /** Wallet paid from (expense) or moved from (move). */
  from: string;
  /** Wallet moved to (move). */
  to: string;
  /** Where money in goes (contribution): Household, or Cash for money handed over as cash. */
  into?: 'household' | 'cash';
  by: string;
  date: ISODate;
  note: string;
}

/** Cash payments come out of Cash, and everything else defaults to Household. */
export const walletForMode = (mode: PaymentMode): string => (mode === 'cash' ? CASH_WALLET : HOUSEHOLD_WALLET);

/**
 * A blank form: today's date and me as the payer. An expense starts with the
 * last-used payment mode; a move starts as an ATM withdrawal (Household → Cash)
 * unless `move` says otherwise.
 */
export function newDraft(
  state: AppState,
  today: ISODate,
  kind: EntryKind = 'expense',
  move: { from: string; to: string } = { from: HOUSEHOLD_WALLET, to: CASH_WALLET },
): EntryDraft {
  return {
    kind,
    amount: '',
    cat: null,
    mode: state.lastMode,
    from: kind === 'move' ? move.from : walletForMode(state.lastMode),
    to: move.to,
    by: state.me,
    date: today,
    note: '',
  };
}

/** The form for editing an existing entry. */
export function draftFromEntry(e: Entry, state: AppState): EntryDraft {
  const base = newDraft(state, e.date, e.kind);
  const common = { ...base, amount: paiseToInput(e.amount), by: e.by, date: e.date, note: e.note ?? '' };
  switch (e.kind) {
    case 'expense':
      return { ...common, cat: e.cat, mode: e.mode, from: e.from };
    case 'contribution':
      return { ...common, into: e.to === CASH_WALLET ? 'cash' : 'household' };
    case 'move':
      return { ...common, from: e.from, to: e.to };
  }
}

export type DraftResult = { ok: true; entry: Entry } | { ok: false; error: string };

/**
 * Check a draft and turn it into an entry. `id` and `createdAt` come from the
 * caller: a new id for a new entry, the existing ones when editing. Uses
 * `state.entries` for wallet balances and for what the entry was before an edit.
 */
export function draftToEntry(
  d: EntryDraft,
  state: AppState,
  today: ISODate,
  meta: { id: string; createdAt: number },
): DraftResult {
  const bad = (error: string): DraftResult => ({ ok: false, error });
  const h = state.household;
  const amount = parsePaise(d.amount);
  if (amount === null || amount === 0) return bad('Type an amount first.');
  if (!isISODate(d.date)) return bad('Pick a date.');
  if (d.date > today) return bad('The date can’t be in the future.');
  if (!h.members.some((m) => m.id === d.by)) {
    return bad(d.kind === 'contribution' ? 'Pick who gave it.' : 'Pick who paid.');
  }

  // A closed wallet can't be picked, but an old entry that already used it can still be edited.
  const before = state.entries.find((e) => e.id === meta.id);
  const usedBefore = (id: string) =>
    before !== undefined && before.kind !== 'contribution' && (before.from === id || (before.kind === 'move' && before.to === id));
  const walletOk = (id: string) => h.wallets.some((w) => w.id === id && (!w.closed || usedBefore(id)));

  const note = d.note.trim();
  const common = { ...meta, amount, date: d.date, by: d.by, ...(note ? { note } : {}) };

  switch (d.kind) {
    case 'expense': {
      if (!d.cat || !h.categories.some((c) => c.id === d.cat)) return bad('Pick a category.');
      if (!walletOk(d.from)) return bad('Pick where it was paid from.');
      if (d.mode === 'cash' && d.from !== CASH_WALLET) return bad('Cash payments come out of Cash in hand.');
      if (d.mode !== 'cash' && d.from === CASH_WALLET) return bad('Cash in hand only pays in cash.');
      return { ok: true, entry: { ...common, kind: 'expense', cat: d.cat, mode: d.mode, from: d.from } };
    }
    case 'contribution':
      return { ok: true, entry: { ...common, kind: 'contribution', ...(d.into === 'cash' ? { to: CASH_WALLET } : {}) } };
    case 'move': {
      if (!walletOk(d.from)) return bad('Pick where the money comes from.');
      if (!walletOk(d.to) || d.to === d.from) return bad('Pick a different place for the money to go to.');
      const available = availableToMove(state.entries, d.from, d.date, meta.id);
      if (amount > available) {
        const name = walletName(h, d.from);
        return bad(available > 0 ? `${name} only has ${formatINR(available)} to move.` : `${name} has no money to move.`);
      }
      return { ok: true, entry: { ...common, kind: 'move', from: d.from, to: d.to } };
    }
  }
}
