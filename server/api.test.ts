/** @jest-environment node */
import { spent, walletBalance } from '../src/domain/ledger';
import type { Entry } from '../src/domain/types';
import { handle } from './api';
import type { Snapshot } from './db/repo';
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

const quiet = jest.fn();

/** Call the API like a phone would. */
async function call(method: string, path: string, opts: { token?: string; body?: unknown; ip?: string; raw?: string } = {}) {
  const headers: Record<string, string> = { 'x-nf-client-connection-ip': opts.ip ?? '203.0.113.7' };
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined || opts.raw !== undefined) headers['content-type'] = 'application/json';
  const res = await handle(
    new Request(`https://sen.example/api${path}`, {
      method,
      headers,
      body: opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    }),
    { sql, today: () => '2026-11-30', log: quiet },
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, headers: res.headers };
}

async function newHousehold() {
  const r = await call('POST', '/households', {
    body: { householdName: 'Agarwal Family', myName: 'Tushar', otherNames: ['Asha'] },
  });
  expect(r.status).toBe(201);
  return r.body as { token: string; snapshot: Snapshot };
}

const expense = (s: Snapshot, over: Partial<Entry> = {}): Entry =>
  ({ id: 'e1', kind: 'expense', date: '2026-11-05', amount: 125000, cat: s.household.categories[0].id, mode: 'upi', from: 'household', by: s.me, createdAt: 1, ...over }) as Entry;

test('two phones share one household: create, join with the code, and see each other’s entries', async () => {
  const phoneA = await newHousehold();
  const code = phoneA.snapshot.household.code;

  const lookup = await call('POST', '/join/lookup', { body: { code }, ip: '198.51.100.2' });
  expect(lookup.status).toBe(200);
  expect(lookup.body.householdName).toBe('Agarwal Family');
  const asha = lookup.body.members.find((m: { name: string }) => m.name === 'Asha');

  const joined = await call('POST', '/join', { body: { code, memberId: asha.id }, ip: '198.51.100.2' });
  expect(joined.status).toBe(200);
  const phoneB = joined.body as { token: string; snapshot: Snapshot };
  expect(phoneB.snapshot.me).toBe(asha.id);
  expect(phoneB.token).not.toBe(phoneA.token);

  expect((await call('PUT', '/entries/e1', { token: phoneA.token, body: expense(phoneA.snapshot) })).status).toBe(200);
  expect(
    (await call('PUT', '/entries/e2', { token: phoneB.token, body: expense(phoneB.snapshot, { id: 'e2', amount: 50050 }) })).status,
  ).toBe(200);

  for (const token of [phoneA.token, phoneB.token]) {
    const state = await call('GET', '/state', { token });
    expect(state.status).toBe(200);
    expect(state.body.entries.map((e: Entry) => e.id)).toEqual(['e1', 'e2']);
    expect(spent(state.body.entries, '2026-11')).toBe(175050);
  }
  expect((await call('GET', '/state', { token: phoneA.token })).headers.get('cache-control')).toBe('no-store');
});

test('without a valid token, household data is refused with 401', async () => {
  const a = await newHousehold();
  expect((await call('GET', '/state')).status).toBe(401);
  expect((await call('GET', '/state', { token: 'made-up' })).status).toBe(401);
  expect((await call('PUT', '/entries/e1', { body: expense(a.snapshot) })).status).toBe(401);
  expect((await call('DELETE', '/entries/e1')).status).toBe(401);
  expect((await call('POST', '/code')).status).toBe(401);
});

test('after leaving, the token stops working', async () => {
  const a = await newHousehold();
  expect((await call('POST', '/leave', { token: a.token })).status).toBe(204);
  expect((await call('GET', '/state', { token: a.token })).status).toBe(401);
});

test('wrong codes: 400 with a readable message (not 404, which Netlify retries), then 429 after 10 in an hour', async () => {
  const a = await newHousehold();
  const wrong = a.snapshot.household.code === '111111' ? '222222' : '111111';
  for (let i = 0; i < 10; i++) {
    const r = await call('POST', '/join/lookup', { body: { code: wrong } });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/No household has that code/);
  }
  const blocked = await call('POST', '/join', { body: { code: a.snapshot.household.code, name: 'Guess' } });
  expect(blocked.status).toBe(429);
  expect(blocked.body.error).toBe('Too many wrong codes. Try again in an hour.');
});

test('a new code stops new joins with the old one', async () => {
  const a = await newHousehold();
  const fresh = await call('POST', '/code', { token: a.token });
  expect(fresh.status).toBe(200);
  expect(fresh.body.household.code).not.toBe(a.snapshot.household.code);
  expect((await call('POST', '/join/lookup', { body: { code: a.snapshot.household.code } })).status).toBe(400);
  expect((await call('GET', '/state', { token: a.token })).status).toBe(200);
});

test('household B cannot delete household A’s entry', async () => {
  const a = await newHousehold();
  const b = await call('POST', '/households', { body: { householdName: 'Other', myName: 'Ravi', otherNames: [] } });
  await call('PUT', '/entries/e1', { token: a.token, body: expense(a.snapshot) });
  expect((await call('DELETE', '/entries/e1', { token: b.body.token })).status).toBe(204);
  expect((await call('GET', '/state', { token: a.token })).body.entries).toHaveLength(1);
});

test('bad input gets 400 with the reason, and nothing is saved', async () => {
  const a = await newHousehold();
  const r = await call('PUT', '/entries/e1', { token: a.token, body: expense(a.snapshot, { amount: 12.5 }) });
  expect(r.status).toBe(400);
  expect(r.body.error).toMatch(/whole number of paise/);
  expect((await call('PUT', '/entries/zz', { token: a.token, body: expense(a.snapshot) })).status).toBe(400);
  expect((await call('PUT', '/entries/e1', { token: a.token, raw: '{not json' })).status).toBe(400);
  expect((await call('POST', '/households', { body: { householdName: '', myName: 'T' } })).body.error).toBe(
    'Household name can’t be empty.',
  );
  expect((await call('PUT', '/entries/e1', { token: a.token, raw: JSON.stringify({ note: 'x'.repeat(70000) }) })).status).toBe(413);
  expect((await call('GET', '/state', { token: a.token })).body.entries).toEqual([]);
});

test('categories: add, rename and hide over the API', async () => {
  const a = await newHousehold();
  const added = await call('POST', '/categories', { token: a.token, body: { name: 'Medical' } });
  const med = added.body.household.categories.find((c: { name: string }) => c.name === 'Medical');
  const renamed = await call('PATCH', `/categories/${med.id}`, { token: a.token, body: { name: 'Doctor', hidden: true } });
  expect(renamed.body.household.categories.find((c: { id: string }) => c.id === med.id)).toEqual({
    id: med.id,
    name: 'Doctor',
    hidden: true,
  });
});

test('wallets over the API: add, rename, and close with the money moved back', async () => {
  const a = await newHousehold();
  const added = await call('POST', '/wallets', { token: a.token, body: { name: 'Travel' } });
  expect(added.status).toBe(200);
  const travel = added.body.household.wallets.find((w: { name: string }) => w.name === 'Travel');
  const renamed = await call('PATCH', `/wallets/${travel.id}`, { token: a.token, body: { name: 'Goa' } });
  expect(renamed.body.household.wallets.find((w: { id: string }) => w.id === travel.id).name).toBe('Goa');
  expect((await call('PATCH', `/wallets/${travel.id}`, { token: a.token, body: {} })).status).toBe(400);

  const topUp = { id: 'c1', kind: 'contribution', date: '2026-11-01', amount: 900_00, by: a.snapshot.me, createdAt: 1 };
  const reserve = { id: 'm1', kind: 'move', date: '2026-11-02', amount: 400_00, by: a.snapshot.me, from: 'household', to: travel.id, createdAt: 2 };
  expect((await call('PUT', '/entries/c1', { token: a.token, body: topUp })).status).toBe(200);
  expect((await call('PUT', '/entries/m1', { token: a.token, body: reserve })).status).toBe(200);
  const tooMuch = await call('PUT', '/entries/m2', { token: a.token, body: { ...reserve, id: 'm2', amount: 600_00 } });
  expect(tooMuch.status).toBe(400);
  expect(tooMuch.body.error).toBe('Bank & UPI only has ₹500.00 to move.');

  const unsure = await call('POST', `/wallets/${travel.id}/close`, { token: a.token, body: {} });
  expect(unsure.status).toBe(400);
  const closed = await call('POST', `/wallets/${travel.id}/close`, { token: a.token, body: { to: 'household' } });
  expect(closed.status).toBe(200);
  expect(closed.body.household.wallets.find((w: { id: string }) => w.id === travel.id).closed).toBe(true);
  expect(walletBalance(closed.body.entries, 'household')).toBe(900_00);
});

test('unknown addresses are 404, and server faults are 500 without details', async () => {
  const a = await newHousehold();
  expect((await call('GET', '/nope', { token: a.token })).status).toBe(404);
  expect((await call('GET', '/entries/%E0%A4%A', { token: a.token })).status).toBe(400);
  const broken = await handle(new Request('https://sen.example/api/households', { method: 'POST', body: '{"householdName":"A","myName":"B"}' }), {
    sql: { query: () => Promise.reject(new Error('connection refused at 10.0.0.5')), transaction: () => Promise.reject(new Error('down')) },
    log: quiet,
  });
  expect(broken.status).toBe(500);
  expect(await broken.text()).not.toContain('10.0.0.5');
});
