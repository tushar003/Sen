/** @jest-environment node */
// The phone's store (src/storage/apiStore.ts) against the real API and a real
// Postgres (PGlite): everything but the network.
import { HouseholdError } from '../src/domain/household';
import type { Entry } from '../src/domain/types';
import { createApiStore, LEGACY_KEY, SESSION_KEY } from '../src/storage/apiStore';
import { ConnectionError, SignedOutError } from '../src/storage/store';
import { handle } from './api';
import type { Sql } from './db/sql';
import { createTestDb } from './test/testDb';

let sql: Sql;
let reset: () => Promise<void>;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ sql, reset, close } = await createTestDb());
});
beforeEach(() => reset());
afterAll(() => close());

/** A phone's localStorage. */
function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

/** A phone: its own storage, talking to the shared server. */
function phone(storage = fakeStorage()) {
  const fetchFn = ((url: string, init?: RequestInit) =>
    handle(new Request(`https://sen.test${url}`, init), { sql, today: () => '2026-11-30', log: () => undefined })) as typeof fetch;
  return { storage, store: createApiStore({ storage, fetchFn }) };
}

const entry = (id: string, cat: string, by: string, amount = 1250): Entry => ({
  id, kind: 'expense', date: '2026-11-05', amount, cat, mode: 'cash', from: 'cash', by, createdAt: 1,
});

test('a phone with no household loads nothing, and old v1 local data is removed', async () => {
  const storage = fakeStorage();
  storage.setItem(LEGACY_KEY, '{"v":1}');
  const { store } = phone(storage);
  expect(await store.load()).toBeNull();
  expect(storage.getItem(LEGACY_KEY)).toBeNull();
});

test('create on one phone, join on another, and both see the same entries', async () => {
  const a = phone();
  const created = await a.store.createHousehold({ householdName: 'Agarwal Family', myName: 'Tushar', otherNames: ['Asha'] });
  // Only the token and last mode are kept on the phone; the household lives on the server.
  expect(Object.keys(JSON.parse(a.storage.getItem(SESSION_KEY)!))).toEqual(['token', 'lastMode']);

  const b = phone();
  const info = await b.store.lookupCode(created.household.code);
  const asha = info.members.find((m) => m.name === 'Asha')!;
  const joined = await b.store.join(created.household.code, { memberId: asha.id });
  expect(joined.me).toBe(asha.id);

  const cat = created.household.categories[0].id;
  await a.store.saveEntry(entry('e1', cat, created.me, 64000));
  await b.store.saveEntry(entry('e2', cat, asha.id, 12000));
  await b.store.setLastMode('cash');

  const seenByA = await a.store.load();
  const seenByB = await b.store.load();
  expect(seenByA!.entries.map((e) => e.id)).toEqual(['e1', 'e2']);
  expect(seenByB!.entries).toEqual(seenByA!.entries);
  expect(seenByB!.lastMode).toBe('cash');
  expect(seenByA!.lastMode).toBe('upi');

  await b.store.deleteEntry('e1');
  await a.store.deleteEntry('e1'); // already gone: still fine
  expect((await a.store.load())!.entries.map((e) => e.id)).toEqual(['e2']);
});

test('category and code changes come back as the updated household', async () => {
  const { store } = phone();
  const s = await store.createHousehold({ householdName: 'Home', myName: 'Tushar', otherNames: [] });
  const h = await store.addCategory('Medical');
  const med = h.categories.find((c) => c.name === 'Medical')!;
  expect((await store.renameCategory(med.id, 'Doctor')).categories.find((c) => c.id === med.id)!.name).toBe('Doctor');
  expect((await store.setCategoryHidden(med.id, true)).categories.find((c) => c.id === med.id)!.hidden).toBe(true);
  expect((await store.newCode()).code).not.toBe(s.household.code);
});

test('wallets: add, rename and close come back from the server', async () => {
  const { store } = phone();
  const s = await store.createHousehold({ householdName: 'Home', myName: 'Tushar', otherNames: [] });
  const travel = (await store.addWallet('Travel')).wallets.find((w) => w.name === 'Travel')!;
  expect((await store.renameWallet(travel.id, 'Goa')).wallets.find((w) => w.id === travel.id)!.name).toBe('Goa');
  await store.saveEntry({ id: 'c1', kind: 'contribution', date: '2026-11-01', amount: 500, by: s.me, createdAt: 1 });
  await store.saveEntry({ id: 'm1', kind: 'move', date: '2026-11-02', amount: 200, by: s.me, from: 'household', to: travel.id, createdAt: 2 });
  const closed = await store.closeWallet(travel.id, 'household');
  expect(closed.household.wallets.find((w) => w.id === travel.id)!.closed).toBe(true);
  expect(closed.entries).toHaveLength(3);
});

test('server messages arrive as HouseholdError, for the screen to show', async () => {
  const { store } = phone();
  await expect(store.lookupCode('123456')).rejects.toThrow(HouseholdError);
  await expect(store.createHousehold({ householdName: '', myName: 'T', otherNames: [] })).rejects.toThrow(
    'Household name can’t be empty.',
  );
});

test('leaving signs this phone out, and a revoked phone loads nothing', async () => {
  const a = phone();
  const created = await a.store.createHousehold({ householdName: 'Home', myName: 'Tushar', otherNames: ['Asha'] });
  const b = phone();
  await b.store.join(created.household.code, { name: 'Ravi' });
  await b.store.leave();
  expect(b.storage.getItem(SESSION_KEY)).toBeNull();
  expect(await b.store.load()).toBeNull();
  await expect(b.store.saveEntry(entry('x', created.household.categories[0].id, created.me))).rejects.toThrow(SignedOutError);
  expect((await a.store.load())!.household.members.map((m) => m.name)).toEqual(['Tushar', 'Asha', 'Ravi']);
});

test('a token the server no longer knows signs the phone out', async () => {
  const a = phone();
  await a.store.createHousehold({ householdName: 'Home', myName: 'Tushar', otherNames: [] });
  await sql.query('DELETE FROM devices');
  expect(await a.store.load()).toBeNull();
  expect(a.storage.getItem(SESSION_KEY)).toBeNull();
});

test('no network and server faults are ConnectionErrors', async () => {
  const storage = fakeStorage();
  storage.setItem(SESSION_KEY, JSON.stringify({ token: 't', lastMode: 'upi' }));
  const offline = createApiStore({ storage, fetchFn: () => Promise.reject(new TypeError('Failed to fetch')) });
  await expect(offline.load()).rejects.toThrow(ConnectionError);
  const broken = createApiStore({ storage, fetchFn: async () => new Response('<html>Bad gateway</html>', { status: 502 }) });
  await expect(broken.load()).rejects.toThrow('Sen’s server had a problem');
  // The phone keeps its sign-in through outages.
  expect(storage.getItem(SESSION_KEY)).not.toBeNull();
});

test('Sen: saveEntries is all or nothing over the API; botStatus and readScreenshot answer without a key', async () => {
  const { store } = phone();
  const state = await store.createHousehold({ householdName: 'Sharma Family', myName: 'Sunita', otherNames: ['Rahul'] });
  const cat = state.household.categories[0].id;
  const good = (id: string): Entry => ({ id, kind: 'expense', date: '2026-11-05', amount: 1250, cat, mode: 'upi', from: 'household', by: state.me, createdAt: 1 });
  await expect(store.saveEntries([good('s1'), { ...good('s2'), cat: 'nope' } as Entry])).rejects.toBeInstanceOf(HouseholdError);
  expect((await store.load())!.entries).toEqual([]);
  await store.saveEntries([good('s1'), good('s2')]);
  expect((await store.load())!.entries.map((e) => e.id)).toEqual(['s1', 's2']);
  expect(await store.botStatus()).toEqual({ screenshots: false });
  expect(await store.readScreenshot('data:image/jpeg;base64,AAAA')).toEqual({ kind: 'unavailable' });
});
