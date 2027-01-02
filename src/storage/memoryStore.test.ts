import { HouseholdError } from '../domain/household';
import { SEN_TODAY, sharmaState } from '../domain/__fixtures__/senBot';
import type { Entry } from '../domain/types';
import { createMemoryStore } from './memoryStore';

const spend = (id: string, over: Partial<Entry> = {}): Entry =>
  ({ id, kind: 'expense', date: SEN_TODAY, amount: 48800, cat: 'eatingout', mode: 'upi', from: 'household', by: 'sunita', note: 'Coffee', createdAt: 1, ...over }) as Entry;

test('saveEntries is all or nothing, with the server’s checks', async () => {
  const store = createMemoryStore(sharmaState(), null, () => SEN_TODAY);
  await expect(store.saveEntries([spend('a'), spend('b', { date: '2027-01-03' })])).rejects.toThrow(HouseholdError);
  expect((await store.load())!.entries).toEqual([]);
  await store.saveEntries([spend('a'), spend('b')]);
  expect((await store.load())!.entries.map((e) => e.id)).toEqual(['a', 'b']);
});

test('the fake reader and the screenshots switch', async () => {
  const on = createMemoryStore(sharmaState(), null, () => SEN_TODAY, { screenshots: true, reader: async () => ({ kind: 'failed' }) });
  expect(await on.botStatus()).toEqual({ screenshots: true });
  expect(await on.readScreenshot('data:image/png;base64,AA')).toEqual({ kind: 'failed' });
  const off = createMemoryStore(sharmaState(), null, () => SEN_TODAY, { screenshots: false, reader: async () => ({ kind: 'failed' }) });
  expect(await off.readScreenshot('data:image/png;base64,AA')).toEqual({ kind: 'unavailable' });
});
