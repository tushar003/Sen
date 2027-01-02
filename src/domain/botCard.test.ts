import { applyDraft, blockReason, buildRows, cardEntries, cardTotal, countedRows, effective, markDuplicates, rememberedLine, rowToDraft, spendsLabel, type CardDefaults } from './botCard';
import { parseSpendList } from './botParse';
import { FOUNDER_LIST, SEN_TODAY, sharmaState } from './__fixtures__/senBot';
import type { Entry } from './types';

const d: CardDefaults = { date: SEN_TODAY, mode: 'upi', by: 'sunita' };
let n = 0;
const id = () => `r${++n}`;
const rows = (text: string, entries: Entry[] = []) => buildRows(parseSpendList(text, SEN_TODAY).rows, sharmaState(entries), d, id);

beforeEach(() => {
  n = 0;
});

test('the founder’s list: 5 rows, ₹904.00, categories and guesses', () => {
  const r = rows(FOUNDER_LIST);
  expect(r.map((x) => [x.note, x.cat, x.guessed])).toEqual([
    ['Tickets', 'transport', true],
    ['Coffee', 'eatingout', false],
    ['Mandir', 'misc', true],
    ['Chap', 'eatingout', true],
    ['Dal', 'groceries', false],
  ]);
  expect(r[2].suggestNew).toEqual({ name: 'Donations', hidden: false });
  expect(cardTotal(r)).toBe(90400);
  expect(spendsLabel(5, cardTotal(r))).toBe('5 spends · ₹904.00');
  expect(blockReason(r, d, SEN_TODAY)).toBeNull();
});

test('a saved Coffee ₹488 from yesterday makes that row a skipped duplicate until "Add anyway"', () => {
  const saved: Entry = { id: 'old', kind: 'expense', date: '2027-01-01', amount: 48800, cat: 'eatingout', mode: 'upi', from: 'household', by: 'rahul', note: 'Coffee', createdAt: 1 };
  const r = rows(FOUNDER_LIST, [saved]);
  expect(r[1].dup).toMatchObject({ by: 'rahul', note: 'Coffee', amount: 48800, date: '2027-01-01', inCard: false, add: false });
  expect(countedRows(r)).toHaveLength(4);
  expect(cardTotal(r)).toBe(41600);
  const added = r.map((x) => (x.dup ? { ...x, dup: { ...x.dup, add: true } } : x));
  expect(cardTotal(added)).toBe(90400);
  // "Add anyway" survives a re-check.
  expect(markDuplicates(added, [saved], d)[1].dup?.add).toBe(true);
});

test('the same spend twice in one card: the second starts skipped', () => {
  const r = rows('Dal 136\nDal 136');
  expect(r[0].dup).toBeUndefined();
  expect(r[1].dup).toMatchObject({ inCard: true, note: 'Dal' });
});

test('two numbers block Save until one is picked', () => {
  const r = rows('2 chai 40');
  expect(blockReason(r, d, SEN_TODAY)).toBe('Pick the amount for 1 spend first');
  expect(blockReason([{ ...r[0], amount: 4000, amountChoices: undefined }], d, SEN_TODAY)).toBeNull();
});

test('removing every row leaves nothing to save', () => {
  expect(blockReason(rows('Dal 136').map((x) => ({ ...x, removed: true })), d, SEN_TODAY)).toBe('Nothing to save');
});

test('a future date blocks Save', () => {
  expect(blockReason(rows('Dal 136').map((x) => ({ ...x, date: '2027-01-03' })), d, SEN_TODAY)).toBe('A date can’t be in the future.');
});

test('cash in a line: the row pays from Cash; defaults apply to the rest', () => {
  const r = rows('Sabzi 450 cash\nDal 136');
  expect(effective(r[0], d)).toEqual({ date: SEN_TODAY, mode: 'cash', by: 'sunita', from: 'cash' });
  expect(effective(r[1], { ...d, mode: 'card', by: 'rahul' })).toEqual({ date: SEN_TODAY, mode: 'card', by: 'rahul', from: 'household' });
  const out = cardEntries(r, d, sharmaState(), SEN_TODAY, () => ({ id: id(), createdAt: 5 }));
  expect(out.ok && out.entries.map((e) => e.kind === 'expense' && [e.note, e.amount, e.mode, e.from])).toEqual([
    ['Sabzi', 45000, 'cash', 'cash'],
    ['Dal', 13600, 'upi', 'household'],
  ]);
});

test('the full editor’s draft round-trips, and only differences from the defaults stick', () => {
  const [row] = rows('Coffee 488');
  const draft = rowToDraft(row, d);
  expect(draft).toMatchObject({ kind: 'expense', amount: '488', cat: 'eatingout', mode: 'upi', from: 'household', by: 'sunita', date: SEN_TODAY, note: 'Coffee' });
  const changed = applyDraft(row, { ...draft, amount: '500', by: 'rahul' }, d);
  expect(changed).toMatchObject({ amount: 50000, by: 'rahul' });
  expect(changed.mode).toBeUndefined();
  expect(changed.date).toBeUndefined();
});

test('what Sen says it learned', () => {
  const r = rows(FOUNDER_LIST);
  const name = (c: string) => ({ don: 'Donations', groceries: 'Groceries', misc: 'Misc' })[c] ?? c;
  expect(rememberedLine(r, name)).toBeNull();
  const one = r.map((x) => (x.note === 'Mandir' ? { ...x, cat: 'don' } : x));
  expect(rememberedLine(one, name)).toBe('Got it. Next time, Mandir goes to Donations.');
  const two = one.map((x) => (x.note === 'Chap' ? { ...x, cat: 'groceries' } : x));
  expect(rememberedLine(two, name)).toBe('Got it. Next time, Mandir goes to Donations and Chap to Groceries.');
  const three = two.map((x) => (x.note === 'Tickets' ? { ...x, cat: 'misc' } : x));
  expect(rememberedLine(three, name)).toBe("Got it. I'll remember these 3 categories.");
});
