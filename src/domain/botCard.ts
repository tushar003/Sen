import { categoriseRow } from './botCategory';
import type { ParsedRow } from './botParse';
import { possibleDuplicate } from './duplicates';
import { draftToEntry, walletForMode, type EntryDraft } from './entryDraft';
import { formatINR, paiseToInput, parsePaise } from './money';
import type { AppState, Entry, ISODate, Paise, PaymentMode } from './types';

/**
 * The card of spends Sen proposes: rows, the card-wide defaults (date, mode,
 * payer), and the rules for what Save does. Pure; the card UI only calls these.
 */

export interface CardDefaults {
  date: ISODate;
  mode: PaymentMode;
  by: string;
}

/** A possible duplicate: the entry (or earlier row) this spend looks like. */
export interface DuplicateMark {
  note: string;
  amount: Paise;
  date: ISODate;
  /** Who added the saved entry; absent when it is another row of this card. */
  by?: string;
  inCard: boolean;
  /** The user tapped "Add anyway". Until then the row is skipped. */
  add: boolean;
}

export interface CardRow {
  id: string;
  /** What the user typed for this spend. */
  line: string;
  note: string;
  /** Null until one of `amountChoices` is picked (or the amount is typed). */
  amount: Paise | null;
  amountChoices?: Paise[];
  /** From a screenshot whose amount needs a second look. */
  amountCheck?: boolean;
  cat: string;
  guessed: boolean;
  /** The category Sen proposed, to say afterwards what it learned. */
  proposedCat: string;
  suggestNew?: { name: string; hidden: boolean };
  /** Set only when this row differs from the card's defaults. */
  mode?: PaymentMode;
  from?: string;
  date?: ISODate;
  by?: string;
  dateCheck?: boolean;
  modeCheck?: boolean;
  removed?: boolean;
  dup?: DuplicateMark;
}

/** The row's date, mode, payer and wallet after the card's defaults. */
export function effective(row: CardRow, d: CardDefaults) {
  const mode = row.mode ?? d.mode;
  const from = row.from && (mode === 'cash') === (row.from === walletForMode('cash')) ? row.from : walletForMode(mode);
  return { date: row.date ?? d.date, mode, by: row.by ?? d.by, from };
}

/** Rows that Save will save: not removed, and not a possible duplicate unless "Add anyway" was tapped. */
export const countedRows = (rows: readonly CardRow[]) => rows.filter((r) => !r.removed && !(r.dup && !r.dup.add));

export const cardTotal = (rows: readonly CardRow[]): Paise => countedRows(rows).reduce((t, r) => t + (r.amount ?? 0), 0);

/** Mark rows that look like a saved entry, or like an earlier row in this card. Keeps "Add anyway" if still a match. */
export function markDuplicates(rows: readonly CardRow[], entries: readonly Entry[], d: CardDefaults): CardRow[] {
  const earlier: { amount: Paise; date: ISODate; note: string }[] = [];
  return rows.map((row) => {
    if (row.removed || row.amount === null) {
      const { dup: _drop, ...rest } = row;
      void _drop;
      return rest;
    }
    const date = effective(row, d).date;
    const match = possibleDuplicate({ amount: row.amount, date }, entries, earlier);
    earlier.push({ amount: row.amount, date, note: row.note });
    const { dup: previous, ...rest } = row;
    if (!match) return rest;
    const mark: DuplicateMark =
      'kind' in match
        ? { note: match.note ?? '', amount: match.amount, date: match.date, by: match.by, inCard: false, add: false }
        : { note: match.note, amount: match.amount, date: match.date, inCard: true, add: false };
    return { ...rest, dup: { ...mark, add: previous?.add ?? false } };
  });
}

/** Rows for parsed lines: categories from the family's entries and built-in words, then duplicates. */
export function buildRows(
  parsed: readonly ParsedRow[],
  state: AppState,
  d: CardDefaults,
  makeId: () => string,
): CardRow[] {
  const rows = parsed.map((p): CardRow => {
    const c = categoriseRow(p.note, state.entries, state.household);
    return {
      id: makeId(),
      line: p.line,
      note: p.note,
      amount: p.amount,
      ...(p.amountChoices ? { amountChoices: p.amountChoices } : {}),
      cat: c.cat,
      guessed: c.guessed,
      proposedCat: c.cat,
      ...(c.suggestNew ? { suggestNew: c.suggestNew } : {}),
      ...(p.mode && p.mode !== d.mode ? { mode: p.mode } : {}),
      ...(p.date && p.date !== d.date ? { date: p.date } : {}),
    };
  });
  return markDuplicates(rows, state.entries, d);
}

/** Why Save can't run yet, or null. */
export function blockReason(rows: readonly CardRow[], d: CardDefaults, today: ISODate): string | null {
  const counted = countedRows(rows);
  if (counted.length === 0) return 'Nothing to save';
  const missing = counted.filter((r) => r.amount === null).length;
  if (missing > 0) return `Pick the amount for ${missing} spend${missing === 1 ? '' : 's'} first`;
  if (counted.some((r) => r.amount === 0)) return 'An amount can’t be ₹0. Change it or remove that spend.';
  if (counted.some((r) => effective(r, d).date > today)) return 'A date can’t be in the future.';
  return null;
}

/** The add/edit form's draft for one row, for the full editor. */
export function rowToDraft(row: CardRow, d: CardDefaults): EntryDraft {
  const e = effective(row, d);
  return {
    kind: 'expense',
    amount: row.amount === null ? '' : paiseToInput(row.amount),
    cat: row.cat,
    mode: e.mode,
    from: e.from,
    to: walletForMode('cash'),
    by: e.by,
    date: e.date,
    note: row.note,
  };
}

/** A row after the full editor's Done. Fields equal to the card defaults stay on the defaults. */
export function applyDraft(row: CardRow, draft: EntryDraft, d: CardDefaults): CardRow {
  const amount = parsePaise(draft.amount);
  const {
    amountChoices: _c, amountCheck: _a, mode: _m, from: _f, date: _d, by: _b, dateCheck: _dc, modeCheck: _mc, ...rest
  } = row;
  void [_c, _a, _m, _f, _d, _b, _dc, _mc];
  const cat = draft.cat ?? row.cat;
  return {
    ...rest,
    amount,
    note: draft.note.trim(),
    cat,
    guessed: cat === row.cat ? row.guessed : false,
    ...(draft.mode !== d.mode ? { mode: draft.mode } : {}),
    ...(draft.from !== walletForMode(draft.mode) ? { from: draft.from } : {}),
    ...(draft.date !== d.date ? { date: draft.date } : {}),
    ...(draft.by !== d.by ? { by: draft.by } : {}),
  };
}

/**
 * The entries Save writes, checked with the add form's own rules. All or nothing:
 * the first invalid row stops it.
 */
export function cardEntries(
  rows: readonly CardRow[],
  d: CardDefaults,
  state: AppState,
  today: ISODate,
  meta: () => { id: string; createdAt: number },
): { ok: true; entries: Entry[] } | { ok: false; error: string } {
  const entries: Entry[] = [];
  let acc: AppState = state;
  for (const row of countedRows(rows)) {
    const result = draftToEntry(rowToDraft(row, d), acc, today, meta());
    if (!result.ok) return { ok: false, error: row.note ? `${row.note}: ${result.error}` : result.error };
    entries.push(result.entry);
    acc = { ...acc, entries: [...acc.entries, result.entry] };
  }
  return { ok: true, entries };
}

/** "Got it. Next time, Mandir goes to Donations." for categories the user changed, or null. */
export function rememberedLine(rows: readonly CardRow[], catName: (id: string) => string): string | null {
  const seen = new Set<string>();
  const changed: { note: string; cat: string }[] = [];
  for (const r of countedRows(rows)) {
    const key = r.note.trim().toLowerCase();
    if (r.cat === r.proposedCat || !key || seen.has(key)) continue;
    seen.add(key);
    changed.push({ note: r.note.trim(), cat: catName(r.cat) });
  }
  if (changed.length === 0) return null;
  if (changed.length === 1) return `Got it. Next time, ${changed[0].note} goes to ${changed[0].cat}.`;
  if (changed.length === 2) {
    return `Got it. Next time, ${changed[0].note} goes to ${changed[0].cat} and ${changed[1].note} to ${changed[1].cat}.`;
  }
  return `Got it. I'll remember these ${changed.length} categories.`;
}

/** "5 spends · ₹904.00" / "1 spend · ₹80.00". */
export function spendsLabel(n: number, total: Paise): string {
  return `${n} spend${n === 1 ? '' : 's'} · ${formatINR(total)}`;
}
