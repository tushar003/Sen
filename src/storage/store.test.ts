import { createHousehold } from '../domain/household';
import type { AppState } from '../domain/types';
import { createLocalStore, STORAGE_KEY } from './localStore';
import { createMemoryStore } from './memoryStore';
import type { Store } from './store';

const { household, me } = createHousehold({ householdName: 'Agarwal Family', myName: 'Tushar', otherNames: ['Asha'] });
const state: AppState = {
  v: 1,
  household,
  me,
  lastMode: 'upi',
  entries: [{ id: 'e1', kind: 'atm', date: '2026-11-01', amount: 500000, by: me, createdAt: 1 }],
};

describe.each<[string, () => Store]>([
  ['localStore', () => createLocalStore(window.localStorage)],
  ['memoryStore', () => createMemoryStore()],
])('%s', (_name, makeStore) => {
  beforeEach(() => window.localStorage.clear());

  test('load is null when nothing is saved', async () => {
    expect(await makeStore().load()).toBeNull();
  });

  test('save then load returns an equal copy', async () => {
    const store = makeStore();
    await store.save(state);
    const loaded = await store.load();
    expect(loaded).toEqual(state);
    expect(loaded).not.toBe(state);
  });

  test('clear removes the data', async () => {
    const store = makeStore();
    await store.save(state);
    await store.clear();
    expect(await store.load()).toBeNull();
  });
});

describe('localStore', () => {
  beforeEach(() => window.localStorage.clear());

  test(`saves under the ${STORAGE_KEY} key`, async () => {
    await createLocalStore().save(state);
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  test('ignores corrupt or unknown-version data instead of crashing', async () => {
    window.localStorage.setItem(STORAGE_KEY, '{not json');
    expect(await createLocalStore().load()).toBeNull();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, v: 2 }));
    expect(await createLocalStore().load()).toBeNull();
  });
});
