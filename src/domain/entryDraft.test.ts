import { draftFromEntry, draftToEntry, newDraft, type EntryDraft } from './entryDraft';
import { household } from './__fixtures__/testMonth';
import type { AppState, Entry } from './types';

const TODAY = '2026-11-20';
const state: AppState = { v: 1, household, me: 'a', lastMode: 'card', entries: [] };
const meta = { id: 'new1', createdAt: 42 };
const draft = (over: Partial<EntryDraft> = {}): EntryDraft => ({ ...newDraft(state, TODAY), ...over });

describe('newDraft', () => {
  test('defaults to today, the last-used payment mode and me as payer', () => {
    expect(newDraft(state, TODAY)).toEqual({
      kind: 'expense', amount: '', cat: null, mode: 'card', by: 'a', to: 't', tkind: 'card', date: TODAY, note: '',
    });
  });

  test('can start as an ATM withdrawal', () => {
    expect(newDraft(state, TODAY, 'atm').kind).toBe('atm');
  });
});

describe('draftToEntry', () => {
  test('builds an expense in paise, trimming the note', () => {
    const r = draftToEntry(draft({ amount: '2840.50', cat: 'groceries', note: '  BigBasket ' }), state, TODAY, meta);
    expect(r).toEqual({
      ok: true,
      entry: { id: 'new1', createdAt: 42, kind: 'expense', amount: 284050, date: TODAY, by: 'a', cat: 'groceries', mode: 'card', note: 'BigBasket' },
    });
  });

  test('leaves out an empty note', () => {
    const r = draftToEntry(draft({ amount: '80', cat: 'transport' }), state, TODAY, meta);
    expect(r.ok && 'note' in r.entry).toBe(false);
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
    [{ amount: '10', kind: 'transfer', tkind: 'member', to: 'a' }, 'Pick who received the money.'],
    [{ amount: '10', kind: 'transfer', tkind: 'member', to: 't', mode: 'card' }, 'Pick how the money was given.'],
  ])('rejects %p', (over, error) => {
    expect(draftToEntry(draft(over), state, TODAY, meta)).toEqual({ ok: false, error });
  });

  test('ATM withdrawal ignores category and mode', () => {
    const r = draftToEntry(draft({ kind: 'atm', amount: '5000', cat: 'misc' }), state, TODAY, meta);
    expect(r).toEqual({ ok: true, entry: { id: 'new1', createdAt: 42, kind: 'atm', amount: 500000, date: TODAY, by: 'a' } });
  });

  test('card bill and member transfer', () => {
    expect(draftToEntry(draft({ kind: 'transfer', tkind: 'card', amount: '24310' }), state, TODAY, meta)).toEqual({
      ok: true, entry: { id: 'new1', createdAt: 42, kind: 'transfer', tkind: 'card', amount: 2431000, date: TODAY, by: 'a' },
    });
    expect(draftToEntry(draft({ kind: 'transfer', tkind: 'member', amount: '2000', to: 'p', mode: 'cash' }), state, TODAY, meta)).toEqual({
      ok: true, entry: { id: 'new1', createdAt: 42, kind: 'transfer', tkind: 'member', to: 'p', mode: 'cash', amount: 200000, date: TODAY, by: 'a' },
    });
  });
});

test('draftFromEntry round-trips every kind', () => {
  const entries: Entry[] = [
    { id: 'e1', createdAt: 1, kind: 'expense', amount: 284050, date: '2026-11-02', by: 't', cat: 'groceries', mode: 'upi', note: 'BigBasket' },
    { id: 'e2', createdAt: 2, kind: 'atm', amount: 500000, date: '2026-11-03', by: 'a' },
    { id: 'e3', createdAt: 3, kind: 'transfer', tkind: 'card', amount: 2431000, date: '2026-11-04', by: 't' },
    { id: 'e4', createdAt: 4, kind: 'transfer', tkind: 'member', to: 'a', mode: 'cash', amount: 200000, date: '2026-11-05', by: 't', note: 'For groceries' },
  ];
  for (const e of entries) {
    expect(draftToEntry(draftFromEntry(e, state), state, TODAY, { id: e.id, createdAt: e.createdAt })).toEqual({ ok: true, entry: e });
  }
});
