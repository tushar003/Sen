import { isISODate } from './dates';
import { paiseToInput, parsePaise } from './money';
import type { AppState, Entry, ISODate, PaymentMode } from './types';

export type EntryKind = Entry['kind'];
export type TransferKind = 'card' | 'member';

/** What the add/edit screen is holding while the user fills it in. */
export interface EntryDraft {
  kind: EntryKind;
  /** The amount box's text, e.g. "2840.50". */
  amount: string;
  cat: string | null;
  mode: PaymentMode;
  by: string;
  /** Receiving member, for a transfer to a member. */
  to: string;
  tkind: TransferKind;
  date: ISODate;
  note: string;
}

/** A blank form: today's date, the last-used payment mode, and me as the payer. */
export function newDraft(state: AppState, today: ISODate, kind: EntryKind = 'expense'): EntryDraft {
  const other = state.household.members.find((m) => m.id !== state.me);
  return {
    kind,
    amount: '',
    cat: null,
    mode: state.lastMode,
    by: state.me,
    to: other ? other.id : state.me,
    tkind: 'card',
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
      return { ...common, cat: e.cat, mode: e.mode };
    case 'atm':
      return common;
    case 'transfer':
      return e.tkind === 'member'
        ? { ...common, tkind: 'member', to: e.to, mode: e.mode }
        : { ...common, tkind: 'card' };
  }
}

export type DraftResult = { ok: true; entry: Entry } | { ok: false; error: string };

/**
 * Check a draft and turn it into an entry. `id` and `createdAt` come from the
 * caller: a new id for a new entry, the existing ones when editing.
 */
export function draftToEntry(
  d: EntryDraft,
  state: AppState,
  today: ISODate,
  meta: { id: string; createdAt: number },
): DraftResult {
  const amount = parsePaise(d.amount);
  if (amount === null || amount === 0) return { ok: false, error: 'Type an amount first.' };
  if (!isISODate(d.date)) return { ok: false, error: 'Pick a date.' };
  if (d.date > today) return { ok: false, error: 'The date can’t be in the future.' };

  const memberIds = new Set(state.household.members.map((m) => m.id));
  if (!memberIds.has(d.by)) return { ok: false, error: 'Pick who paid.' };

  const note = d.note.trim();
  const common = { ...meta, amount, date: d.date, by: d.by, ...(note ? { note } : {}) };

  switch (d.kind) {
    case 'expense': {
      if (!d.cat || !state.household.categories.some((c) => c.id === d.cat)) {
        return { ok: false, error: 'Pick a category.' };
      }
      return { ok: true, entry: { ...common, kind: 'expense', cat: d.cat, mode: d.mode } };
    }
    case 'atm':
      return { ok: true, entry: { ...common, kind: 'atm' } };
    case 'transfer': {
      if (d.tkind === 'card') return { ok: true, entry: { ...common, kind: 'transfer', tkind: 'card' } };
      if (!memberIds.has(d.to) || d.to === d.by) return { ok: false, error: 'Pick who received the money.' };
      if (d.mode === 'card') return { ok: false, error: 'Pick how the money was given.' };
      return { ok: true, entry: { ...common, kind: 'transfer', tkind: 'member', to: d.to, mode: d.mode } };
    }
  }
}
