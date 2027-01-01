import { draftFromEntry, draftToEntry, newDraft, type EntryDraft } from './entryDraft';
import { household } from './__fixtures__/testMonth';
import type { AppState, Entry } from './types';

const TODAY = '2026-11-20';
const funded: Entry[] = [{ id: 'c1', createdAt: 1, kind: 'contribution', amount: 10000_00, date: '2026-11-01', by: 't' }];
const state: AppState = { v: 1, household, me: 'a', lastMode: 'card', entries: funded };
const meta = { id: 'new1', createdAt: 42 };
const draft = (over: Partial<EntryDraft> = {}): EntryDraft => ({ ...newDraft(state, TODAY), ...over });
const moveDraft = (over: Partial<EntryDraft> = {}): EntryDraft => ({ ...newDraft(state, TODAY, 'move'), ...over });

describe('newDraft', () => {
  test('defaults to today, the last-used payment mode, Household, and me as payer', () => {
    expect(newDraft(state, TODAY)).toEqual({
      kind: 'expense', amount: '', cat: null, mode: 'card', from: 'household', to: 'cash', by: 'a', date: TODAY, note: '',
    });
  });

  test('a last-used cash mode starts from the Cash wallet', () => {
    expect(newDraft({ ...state, lastMode: 'cash' }, TODAY).from).toBe('cash');
  });

  test('a move starts as an ATM withdrawal, or between the wallets given', () => {
    expect(newDraft(state, TODAY, 'move')).toMatchObject({ kind: 'move', from: 'household', to: 'cash' });
    expect(newDraft(state, TODAY, 'move', { from: 'cash', to: 'household' })).toMatchObject({ from: 'cash', to: 'household' });
  });
});

describe('draftToEntry', () => {
  test('builds an expense in paise with its wallet, trimming the note', () => {
    const r = draftToEntry(draft({ amount: '2840.50', cat: 'groceries', note: '  BigBasket ' }), state, TODAY, meta);
    expect(r).toEqual({
      ok: true,
      entry: { id: 'new1', createdAt: 42, kind: 'expense', amount: 284050, date: TODAY, by: 'a', cat: 'groceries', mode: 'card', from: 'household', note: 'BigBasket' },
    });
  });

  test('an expense may be paid from a reserved wallet, and may take it negative', () => {
    const r = draftToEntry(draft({ amount: '12000', cat: 'transport', from: 'travel' }), state, TODAY, meta);
    expect(r.ok && r.entry.kind === 'expense' && r.entry.from).toBe('travel');
  });

  test('a contribution needs only an amount and who', () => {
    const r = draftToEntry(draft({ kind: 'contribution', amount: '70000', cat: 'misc' }), state, TODAY, meta);
    expect(r).toEqual({ ok: true, entry: { id: 'new1', createdAt: 42, kind: 'contribution', amount: 7000000, date: TODAY, by: 'a' } });
  });

  test('a move within what the source holds', () => {
    const r = draftToEntry(moveDraft({ amount: '10000', to: 'travel' }), state, TODAY, meta);
    expect(r).toEqual({ ok: true, entry: { id: 'new1', createdAt: 42, kind: 'move', amount: 1000000, date: TODAY, by: 'a', from: 'household', to: 'travel' } });
  });

  test('editing a move does not count its old amount against itself', () => {
    const old: Entry = { id: 'm1', createdAt: 2, kind: 'move', amount: 8000_00, date: '2026-11-05', by: 'a', from: 'household', to: 'cash' };
    const s = { ...state, entries: [...funded, old] };
    const r = draftToEntry({ ...draftFromEntry(old, s), amount: '10000' }, s, TODAY, { id: 'm1', createdAt: 2 });
    expect(r.ok).toBe(true);
  });

  test.each<[Partial<EntryDraft>, string]>([
    [{ amount: '' }, 'Type an amount first.'],
    [{ amount: '0' }, 'Type an amount first.'],
    [{ amount: '12.345', cat: 'misc' }, 'Type an amount first.'],
    [{ amount: '10' }, 'Pick a category.'],
    [{ amount: '10', cat: 'deleted-cat' }, 'Pick a category.'],
    [{ amount: '10', cat: 'misc', date: '2026-11-21' }, 'The date can’t be in the future.'],
    [{ amount: '10', cat: 'misc', date: '' }, 'Pick a date.'],
    [{ amount: '10', cat: 'misc', by: 'ghost' }, 'Pick who paid.'],
    [{ amount: '10', kind: 'contribution', by: 'ghost' }, 'Pick who gave it.'],
    [{ amount: '10', cat: 'misc', from: 'ghost' }, 'Pick where it was paid from.'],
    [{ amount: '10', cat: 'misc', mode: 'cash', from: 'household' }, 'Cash payments come out of Cash in hand.'],
    [{ amount: '10', cat: 'misc', mode: 'upi', from: 'cash' }, 'Cash in hand only pays in cash.'],
    [{ amount: '10', cat: 'misc', mode: 'cash', from: 'travel' }, 'Cash payments come out of Cash in hand.'],
  ])('rejects the expense %p', (over, error) => {
    expect(draftToEntry(draft(over), state, TODAY, meta)).toEqual({ ok: false, error });
  });

  test.each<[Partial<EntryDraft>, string]>([
    [{ amount: '10000.01' }, 'Bank & UPI only has ₹10,000.00 to move.'],
    [{ amount: '1', from: 'cash', to: 'household' }, 'Cash in hand has no money to move.'],
    [{ amount: '1', to: 'household' }, 'Pick a different place for the money to go to.'],
    [{ amount: '1', from: 'ghost' }, 'Pick where the money comes from.'],
    [{ amount: '1', date: '2026-10-31' }, 'Bank & UPI has no money to move.'],
  ])('rejects the move %p', (over, error) => {
    expect(draftToEntry(moveDraft(over), state, TODAY, meta)).toEqual({ ok: false, error });
  });

  test('a closed wallet can’t be picked, but an old entry that used it can still be edited', () => {
    const closed = { ...household, wallets: household.wallets.map((w) => (w.id === 'travel' ? { ...w, closed: true } : w)) };
    const old: Entry = { id: 'x1', createdAt: 3, kind: 'expense', amount: 500, date: '2026-11-10', by: 'a', cat: 'misc', mode: 'upi', from: 'travel' };
    const s: AppState = { ...state, household: closed, entries: [...funded, old] };
    expect(draftToEntry(draft({ amount: '10', cat: 'misc', from: 'travel' }), s, TODAY, meta)).toEqual({ ok: false, error: 'Pick where it was paid from.' });
    expect(draftToEntry({ ...draftFromEntry(old, s), amount: '6' }, s, TODAY, { id: 'x1', createdAt: 3 }).ok).toBe(true);
  });
});

test('draftFromEntry round-trips every kind', () => {
  const entries: Entry[] = [
    { id: 'e1', createdAt: 1, kind: 'expense', amount: 284050, date: '2026-11-02', by: 't', cat: 'groceries', mode: 'upi', from: 'household', note: 'BigBasket' },
    { id: 'e2', createdAt: 2, kind: 'contribution', amount: 500000, date: '2026-11-03', by: 'a' },
    { id: 'e3', createdAt: 3, kind: 'move', amount: 200000, date: '2026-11-05', by: 't', from: 'household', to: 'cash', note: 'ATM' },
  ];
  for (const e of entries) {
    expect(draftToEntry(draftFromEntry(e, state), state, TODAY, { id: e.id, createdAt: e.createdAt })).toEqual({ ok: true, entry: e });
  }
});
