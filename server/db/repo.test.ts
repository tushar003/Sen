/** @jest-environment node */
import { HouseholdError } from '../../src/domain/household';
import { monthSummary, spent, walletBalance } from '../../src/domain/ledger';
import * as fx from '../../src/domain/__fixtures__/testMonth';
import type { Entry } from '../../src/domain/types';
import { createTestDb } from '../test/testDb';
import * as repo from './repo';
import type { Sql } from './sql';

const TODAY = '2026-11-30';
const IP = repo.sha256('203.0.113.7');

let sql: Sql;
let reset: () => Promise<void>;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ sql, reset, close } = await createTestDb());
});
beforeEach(() => reset());
afterAll(() => close());

const create = (otherNames = ['Asha', 'Maa']) =>
  repo.createHousehold(sql, { householdName: 'Agarwal Family', myName: 'Tushar', otherNames });

async function device(token: string) {
  const d = await repo.deviceFromToken(sql, token);
  if (!d) throw new Error('token did not resolve');
  return d;
}

const expense = (over: Partial<Entry> & Record<string, unknown>, cat: string, by: string) =>
  ({ id: 'e1', kind: 'expense', date: '2026-11-05', amount: 1250, cat, mode: 'upi', from: 'household', by, createdAt: 1, ...over }) as Entry;
const contribution = (id: string, amount: number, by: string, date = '2026-11-01') =>
  ({ id, kind: 'contribution', date, amount, by, createdAt: 1 }) as Entry;
const move = (id: string, amount: number, by: string, from: string, to: string, date = '2026-11-05') =>
  ({ id, kind: 'move', date, amount, by, from, to, createdAt: 1 }) as Entry;

describe('creating a household', () => {
  test('stores the household, members and 11 default categories, and returns a device token', async () => {
    const { token, snapshot } = await create();
    expect(snapshot.household.code).toMatch(/^[1-9]\d{5}$/);
    expect(snapshot.household.members.map((m) => [m.name, m.joined])).toEqual([
      ['Tushar', true],
      ['Asha', false],
      ['Maa', false],
    ]);
    expect(snapshot.household.categories).toHaveLength(11);
    expect(snapshot.household.wallets.map((w) => w.id)).toEqual(['household', 'cash']);
    expect(snapshot.me).toBe(snapshot.household.members[0].id);
    expect(snapshot.entries).toEqual([]);
    expect(token.length).toBeGreaterThanOrEqual(40);
  });

  test('stores only a hash of the token, never the token', async () => {
    const { token } = await create();
    const rows = await sql.query<{ token_hash: string }>('SELECT token_hash FROM devices');
    expect(rows).toEqual([{ token_hash: repo.sha256(token) }]);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  test('refuses bad input with a readable message', async () => {
    await expect(repo.createHousehold(sql, { householdName: ' ', myName: 'T', otherNames: [] })).rejects.toThrow(
      'Household name can’t be empty.',
    );
    expect(await sql.query('SELECT * FROM households')).toEqual([]);
  });

  test('two households never share a code, even when the random code clashes', async () => {
    const fixed = () => 0.5; // always the same code
    const a = await repo.createHousehold(sql, { householdName: 'A', myName: 'X', otherNames: [] }, { random: fixed });
    const b = await repo.createHousehold(
      sql,
      { householdName: 'B', myName: 'Y', otherNames: [] },
      { random: (() => { let n = 0; return () => (n++ === 0 ? 0.5 : 0.25); })() },
    );
    expect(a.snapshot.household.code).not.toBe(b.snapshot.household.code);
  });
});

describe('joining with a code', () => {
  test('lookup shows the household name and members to pick from', async () => {
    const { snapshot } = await create();
    const info = await repo.lookupCode(sql, snapshot.household.code, IP);
    expect(info.householdName).toBe('Agarwal Family');
    expect(info.members.map((m) => m.name)).toEqual(['Tushar', 'Asha', 'Maa']);
  });

  test('joining as an existing member marks them joined and opens the same household', async () => {
    const { snapshot } = await create();
    const asha = snapshot.household.members[1];
    const joined = await repo.joinHousehold(sql, snapshot.household.code.slice(0, 3) + ' ' + snapshot.household.code.slice(3), { memberId: asha.id }, IP);
    expect(joined.snapshot.me).toBe(asha.id);
    expect(joined.snapshot.household.members[1].joined).toBe(true);
    expect((await device(joined.token)).householdId).toBe((await sql.query<{ id: string }>('SELECT id FROM households'))[0].id);
  });

  test('joining as a new member adds them; a 7th member is refused', async () => {
    const { snapshot } = await create(['Asha', 'Maa', 'Ravi', 'Neha']);
    const code = snapshot.household.code;
    const sixth = await repo.joinHousehold(sql, code, { name: 'Kabir' }, IP);
    expect(sixth.snapshot.household.members).toHaveLength(6);
    expect(sixth.snapshot.household.members[5]).toMatchObject({ name: 'Kabir', joined: true });
    await expect(repo.joinHousehold(sql, code, { name: 'Zoya' }, IP)).rejects.toThrow('at most 6 members');
    await expect(repo.joinHousehold(sql, code, { name: 'asha' }, IP)).rejects.toThrow(HouseholdError);
  });

  test('an unknown member id is refused', async () => {
    const { snapshot } = await create();
    await expect(repo.joinHousehold(sql, snapshot.household.code, { memberId: 'nobody' }, IP)).rejects.toThrow(
      'not in this household',
    );
  });

  test('a wrong code is not found, and the 11th wrong try in an hour is refused, even with the right code', async () => {
    const { snapshot } = await create();
    const wrong = snapshot.household.code === '111111' ? '222222' : '111111';
    for (let i = 0; i < repo.MAX_WRONG_CODES; i++) {
      await expect(repo.lookupCode(sql, wrong, IP)).rejects.toThrow(repo.NotFoundError);
    }
    await expect(repo.lookupCode(sql, snapshot.household.code, IP)).rejects.toThrow(repo.TooManyAttemptsError);
    // Another network is not affected.
    await expect(repo.lookupCode(sql, snapshot.household.code, repo.sha256('198.51.100.1'))).resolves.toBeTruthy();
    // After an hour it works again.
    await sql.query("UPDATE join_attempts SET at = now() - interval '61 minutes'");
    await expect(repo.lookupCode(sql, snapshot.household.code, IP)).resolves.toBeTruthy();
  });

  test('garbage codes count as wrong codes', async () => {
    await expect(repo.lookupCode(sql, "1' OR '1'='1", IP)).rejects.toThrow(repo.NotFoundError);
    expect(await sql.query('SELECT * FROM join_attempts')).toHaveLength(1);
  });

  test('a new code stops the old one from working; phones that already joined keep access', async () => {
    const { token, snapshot } = await create();
    const oldCode = snapshot.household.code;
    const h = await repo.regenerateCode(sql, await device(token));
    expect(h.code).not.toBe(oldCode);
    await expect(repo.lookupCode(sql, oldCode, IP)).rejects.toThrow(repo.NotFoundError);
    await expect(repo.lookupCode(sql, h.code, IP)).resolves.toBeTruthy();
    expect((await repo.loadSnapshot(sql, await device(token))).household.code).toBe(h.code);
  });
});

describe('devices', () => {
  test('an unknown token resolves to nothing', async () => {
    await create();
    expect(await repo.deviceFromToken(sql, 'not-a-token')).toBeNull();
    expect(await repo.deviceFromToken(sql, '')).toBeNull();
  });

  test('leaving revokes only this phone; the household stays for others', async () => {
    const { token, snapshot } = await create();
    const other = await repo.joinHousehold(sql, snapshot.household.code, { memberId: snapshot.household.members[1].id }, IP);
    await repo.revokeDevice(sql, await device(token));
    expect(await repo.deviceFromToken(sql, token)).toBeNull();
    expect((await repo.loadSnapshot(sql, await device(other.token))).household.name).toBe('Agarwal Family');
  });
});

describe('entries', () => {
  test('save, edit and delete round-trip, in paise', async () => {
    const { token, snapshot } = await create();
    const d = await device(token);
    const [t] = snapshot.household.members;
    const cat = snapshot.household.categories[0].id;
    await repo.saveEntry(sql, d, expense({ amount: 284050, note: 'BigBasket' }, cat, t.id), TODAY);
    expect((await repo.loadSnapshot(sql, d)).entries).toEqual([
      { id: 'e1', kind: 'expense', date: '2026-11-05', amount: 284050, cat, mode: 'upi', from: 'household', by: t.id, note: 'BigBasket', createdAt: 1 },
    ]);
    await repo.saveEntry(sql, d, expense({ amount: 100, mode: 'cash', from: 'cash' }, cat, t.id), TODAY);
    const after = (await repo.loadSnapshot(sql, d)).entries;
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ amount: 100, mode: 'cash', from: 'cash' });
    expect(after[0]).not.toHaveProperty('note');
    expect(await repo.deleteEntry(sql, d, 'e1')).toBe(true);
    expect(await repo.deleteEntry(sql, d, 'e1')).toBe(false);
    expect((await repo.loadSnapshot(sql, d)).entries).toEqual([]);
  });

  test.each<[string, Record<string, unknown>, string]>([
    ['a fractional amount', { amount: 12.5 }, 'whole number of paise'],
    ['a zero amount', { amount: 0 }, 'whole number of paise'],
    ['a negative amount', { amount: -100 }, 'whole number of paise'],
    ['an amount given as text', { amount: '1250' }, 'whole number of paise'],
    ['an expense without a category', { cat: undefined }, 'Pick a category.'],
    ['an unknown category', { cat: 'nope' }, 'Pick a category.'],
    ['an unknown member', { by: 'stranger' }, 'Pick who paid.'],
    ['a future date', { date: '2026-12-01' }, 'can’t be in the future'],
    ['a bad date', { date: '2026-02-30' }, 'Pick a date.'],
    ['an unknown kind', { kind: 'refund' }, 'Unknown kind'],
    ['an old card bill payment', { kind: 'transfer', tkind: 'card' }, 'Unknown kind'],
    ['a cash expense from Household', { mode: 'cash' }, 'Cash payments come out of Cash in hand.'],
    ['an unknown wallet', { from: 'nope' }, 'Pick where it was paid from.'],
    ['a long note', { note: 'x'.repeat(201) }, 'too long'],
  ])('refuses %s', async (_name, over, message) => {
    const { token, snapshot } = await create();
    const d = await device(token);
    const bad = expense(over as Partial<Entry>, snapshot.household.categories[0].id, snapshot.me);
    if ('cat' in over && over.cat === undefined) delete (bad as unknown as Record<string, unknown>).cat;
    await expect(repo.saveEntry(sql, d, bad, TODAY)).rejects.toThrow(message);
    expect(await sql.query('SELECT * FROM entries')).toEqual([]);
  });

  test('the database itself refuses bad rows, even without the app’s checks', async () => {
    const { snapshot } = await create();
    const [{ id }] = await sql.query<{ id: string }>('SELECT id FROM households');
    const insert = (cols: string) =>
      sql.query(`INSERT INTO entries (household_id, id, kind, date, amount_paise, by_member, cat, mode, from_wallet, to_wallet, created_at) VALUES ${cols}`, [id]);
    const me = snapshot.me;
    const cat = snapshot.household.categories[0].id;
    await expect(insert(`($1, 'a', 'expense', '2026-11-01', 0, '${me}', '${cat}', 'upi', 'household', NULL, 1)`)).rejects.toThrow(/check/i);
    await expect(insert(`($1, 'c', 'expense', '2026-11-01', 99999999999, '${me}', '${cat}', 'upi', 'household', NULL, 1)`)).rejects.toThrow(/check/i);
    await expect(insert(`($1, 'd', 'expense', '2026-11-01', 100, '${me}', NULL, 'upi', 'household', NULL, 1)`)).rejects.toThrow(/check/i);
    await expect(insert(`($1, 'e', 'expense', '2026-11-01', 100, 'ghost', '${cat}', 'upi', 'household', NULL, 1)`)).rejects.toThrow(/foreign key/i);
    await expect(insert(`($1, 'f', 'expense', '2026-11-01', 100, '${me}', '${cat}', 'cash', 'household', NULL, 1)`)).rejects.toThrow(/check/i);
    await expect(insert(`($1, 'g', 'expense', '2026-11-01', 100, '${me}', '${cat}', 'upi', 'cash', NULL, 1)`)).rejects.toThrow(/check/i);
    await expect(insert(`($1, 'h', 'move', '2026-11-01', 100, '${me}', NULL, NULL, 'cash', 'cash', 1)`)).rejects.toThrow(/check/i);
    await expect(insert(`($1, 'i', 'move', '2026-11-01', 100, '${me}', NULL, NULL, 'cash', 'ghost', 1)`)).rejects.toThrow(/foreign key/i);
    await expect(insert(`($1, 'j', 'contribution', '2026-11-01', 100, '${me}', NULL, NULL, 'household', NULL, 1)`)).rejects.toThrow(/check/i);
    await expect(insert(`($1, 'k', 'atm', '2026-11-01', 100, '${me}', NULL, NULL, NULL, NULL, 1)`)).rejects.toThrow(/check/i);
    await expect(
      sql.query(`INSERT INTO wallets (household_id, id, name, kind, position) VALUES ($1, 'w', 'cash', 'reserved', 5)`, [id]),
    ).rejects.toThrow(/unique/i);
  });

  test('v2: money in as cash round-trips; the database accepts to_wallet cash and refuses household or a pot', async () => {
    const { token, snapshot } = await create();
    const d = await device(token);
    const me = snapshot.me;
    await repo.saveEntry(sql, d, { ...contribution('mc', 200000, me), to: 'cash' } as Entry, TODAY);
    await repo.saveEntry(sql, d, contribution('mh', 500000, me), TODAY);
    const entries = (await repo.loadSnapshot(sql, d)).entries;
    expect(entries.find((e) => e.id === 'mc')).toEqual({ id: 'mc', kind: 'contribution', date: '2026-11-01', amount: 200000, by: me, to: 'cash', createdAt: 1 });
    expect(entries.find((e) => e.id === 'mh')).not.toHaveProperty('to');
    expect(walletBalance(entries, 'cash')).toBe(200000);
    expect(walletBalance(entries, 'household')).toBe(500000);
    // The app refuses money in to anywhere but Household or Cash.
    await expect(repo.saveEntry(sql, d, { ...contribution('bad', 100, me), to: 'household' } as unknown as Entry, TODAY)).rejects.toThrow(
      'Money in goes to Bank & UPI or Cash.',
    );
    // And so does the database, without the app's checks.
    await repo.addWallet(sql, d, 'Travel', () => 'w-travel');
    const walletId = 'w-travel';
    const [{ id }] = await sql.query<{ id: string }>('SELECT id FROM households');
    const insert = (to: string) =>
      sql.query(
        `INSERT INTO entries (household_id, id, kind, date, amount_paise, by_member, cat, mode, from_wallet, to_wallet, created_at)
         VALUES ($1, $2, 'contribution', '2026-11-01', 100, $3, NULL, NULL, NULL, $4, 1)`,
        [id, `x-${to}`, me, to],
      );
    await expect(insert('cash')).resolves.toBeDefined();
    await expect(insert('household')).rejects.toThrow(/check/i);
    await expect(insert(walletId)).rejects.toThrow(/check/i);
  });

  test('a move can’t spend money its wallet doesn’t have; an expense can', async () => {
    const { token, snapshot } = await create();
    const d = await device(token);
    const me = snapshot.me;
    await repo.saveEntry(sql, d, contribution('c1', 10000_00, me), TODAY);
    await expect(repo.saveEntry(sql, d, move('m1', 10000_01, me, 'household', 'cash'), TODAY)).rejects.toThrow(
      'Bank & UPI only has ₹10,000.00 to move.',
    );
    await repo.saveEntry(sql, d, move('m1', 10000_00, me, 'household', 'cash'), TODAY);
    await repo.saveEntry(sql, d, expense({ id: 'x1', amount: 500_00 }, snapshot.household.categories[0].id, me), TODAY);
    const { entries } = await repo.loadSnapshot(sql, d);
    expect(walletBalance(entries, 'household')).toBe(-500_00);
    expect(walletBalance(entries, 'cash')).toBe(10000_00);
  });

  test('two phones moving the same money at once: only one move is saved', async () => {
    const { token, snapshot } = await create();
    const d = await device(token);
    await repo.saveEntry(sql, d, contribution('c1', 1000, snapshot.me), TODAY);
    const results = await Promise.allSettled([
      repo.saveEntry(sql, d, move('m1', 800, snapshot.me, 'household', 'cash'), TODAY),
      repo.saveEntry(sql, d, move('m2', 800, snapshot.me, 'household', 'cash'), TODAY),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(walletBalance((await repo.loadSnapshot(sql, d)).entries, 'household')).toBe(200);
  });

  test('one household can never read, edit or delete another household’s entries', async () => {
    const a = await create();
    const b = await repo.createHousehold(sql, { householdName: 'Other', myName: 'Ravi', otherNames: [] });
    const da = await device(a.token);
    const db = await device(b.token);
    await repo.saveEntry(sql, da, expense({ id: 'shared-id' }, a.snapshot.household.categories[0].id, a.snapshot.me), TODAY);

    expect((await repo.loadSnapshot(sql, db)).entries).toEqual([]);
    expect(await repo.deleteEntry(sql, db, 'shared-id')).toBe(false);
    // B can't file an entry against A's members or categories.
    await expect(
      repo.saveEntry(sql, db, expense({ id: 'shared-id' }, a.snapshot.household.categories[0].id, a.snapshot.me), TODAY),
    ).rejects.toThrow(HouseholdError);
    // B saving its own entry with the same id leaves A's entry alone.
    await repo.saveEntry(sql, db, expense({ id: 'shared-id', amount: 1 }, b.snapshot.household.categories[0].id, b.snapshot.me), TODAY);
    const aEntries = (await repo.loadSnapshot(sql, da)).entries;
    expect(aEntries).toHaveLength(1);
    expect(aEntries[0].amount).toBe(1250);
    expect((await repo.loadSnapshot(sql, db)).entries.map((e) => e.amount)).toEqual([1]);
  });
});

describe('categories', () => {
  test('add, rename and hide; never deleted; re-adding a hidden name shows it again', async () => {
    const { token } = await create();
    const d = await device(token);
    let h = await repo.addCategory(sql, d, 'Medical');
    const med = h.categories.find((c) => c.name === 'Medical')!;
    expect(h.categories).toHaveLength(12);
    h = await repo.renameCategory(sql, d, med.id, 'Doctor');
    h = await repo.setCategoryHidden(sql, d, med.id, true);
    expect(h.categories.find((c) => c.id === med.id)).toEqual({ id: med.id, name: 'Doctor', hidden: true });
    h = await repo.addCategory(sql, d, 'doctor');
    expect(h.categories.find((c) => c.id === med.id)!.hidden).toBe(false);
    expect(h.categories).toHaveLength(12);
    await expect(repo.addCategory(sql, d, 'Rent')).rejects.toThrow('already a category');
    await expect(repo.renameCategory(sql, d, 'nope', 'X')).rejects.toThrow('no longer exists');
  });
});

describe('wallets', () => {
  test('add and rename a reserved wallet; Household and Cash stay fixed', async () => {
    const { token } = await create();
    const d = await device(token);
    let h = await repo.addWallet(sql, d, 'Travel', () => 'w1');
    expect(h.wallets[2]).toEqual({ id: 'w1', name: 'Travel', kind: 'reserved', closed: false });
    h = await repo.renameWallet(sql, d, 'w1', 'Goa trip');
    expect(h.wallets[2].name).toBe('Goa trip');
    await expect(repo.addWallet(sql, d, 'goa TRIP')).rejects.toThrow('already a pot');
    await expect(repo.renameWallet(sql, d, 'cash', 'Purse')).rejects.toThrow('Cash can’t be renamed.');
  });

  test('closing moves what is left to the chosen wallet, dated today, then closes it', async () => {
    const { token, snapshot } = await create();
    const d = await device(token);
    const me = snapshot.me;
    await repo.addWallet(sql, d, 'Travel', () => 'w1');
    await repo.saveEntry(sql, d, contribution('c1', 5000_00, me), TODAY);
    await repo.saveEntry(sql, d, move('m1', 2000_00, me, 'household', 'w1'), TODAY);

    await expect(repo.closeWallet(sql, d, 'w1', null, TODAY)).rejects.toThrow('Pick where the ₹2,000.00 left in Travel should go.');
    const after = await repo.closeWallet(sql, d, 'w1', 'household', TODAY, () => 'close1');
    expect(after.household.wallets.find((w) => w.id === 'w1')!.closed).toBe(true);
    expect(after.entries.find((e) => e.id === 'close1')).toMatchObject({
      kind: 'move', amount: 2000_00, from: 'w1', to: 'household', date: TODAY, by: me, note: 'Closing Travel',
    });
    expect(walletBalance(after.entries, 'household')).toBe(5000_00);
    // The name is free again, and the closed wallet's entries stay.
    const h = await repo.addWallet(sql, d, 'Travel', () => 'w2');
    expect(h.wallets.map((w) => [w.id, w.closed])).toEqual([['household', false], ['cash', false], ['w1', true], ['w2', false]]);
  });

  test('a wallet that went negative is covered from the chosen wallet before closing', async () => {
    const { token, snapshot } = await create();
    const d = await device(token);
    const me = snapshot.me;
    await repo.addWallet(sql, d, 'Travel', () => 'w1');
    await repo.saveEntry(sql, d, contribution('c1', 5000_00, me), TODAY);
    await repo.saveEntry(sql, d, expense({ from: 'w1', amount: 300_00 }, snapshot.household.categories[0].id, me), TODAY);
    const after = await repo.closeWallet(sql, d, 'w1', 'household', TODAY, () => 'close1');
    expect(after.entries.find((e) => e.id === 'close1')).toMatchObject({ amount: 300_00, from: 'household', to: 'w1' });
    expect(walletBalance(after.entries, 'w1')).toBe(0);
    expect(walletBalance(after.entries, 'household')).toBe(4700_00);
  });

  test('a closed wallet can’t be picked for a new entry', async () => {
    const { token, snapshot } = await create();
    const d = await device(token);
    await repo.addWallet(sql, d, 'Travel', () => 'w1');
    await repo.closeWallet(sql, d, 'w1', null, TODAY);
    await expect(
      repo.saveEntry(sql, d, expense({ from: 'w1' }, snapshot.household.categories[0].id, snapshot.me), TODAY),
    ).rejects.toThrow('Pick where it was paid from.');
  });
});

describe('acceptance: the confirmed November 2026 test month through the database', () => {
  test('totals read back from the database match docs/test-month.md', async () => {
    const ids = [...fx.members.map((m) => m.id), ...fx.categories.map((c) => c.id)];
    const { token } = await repo.createHousehold(
      sql,
      { householdName: fx.household.name, myName: 'Tushar', otherNames: ['Asha', 'Maa'] },
      { makeId: () => ids.shift()! },
    );
    const d = await device(token);
    await repo.addWallet(sql, d, 'Travel', () => 'travel');
    for (const e of fx.entries) await repo.saveEntry(sql, d, e, TODAY);

    const { entries, household } = await repo.loadSnapshot(sql, d);
    expect(entries).toHaveLength(40);
    expect(spent(entries, fx.MONTH, 'everyday')).toBe(92551_00);
    const s = monthSummary(entries, household.wallets, fx.MONTH);
    expect(s.wallets.map((w) => [w.id, w.opening, w.closing])).toEqual([
      ['household', 49001_00, 35965_50],
      ['cash', 0, 3484_50],
      ['travel', 0, 10500_00],
    ]);
    expect([s.available, s.remaining, s.level]).toEqual([152001_00, 39450_00, 'amber']);

    // The same month total straight from SQL.
    const [{ total }] = await sql.query<{ total: string }>(
      `SELECT sum(amount_paise)::text AS total FROM entries
        WHERE kind = 'expense' AND from_wallet IN ('household', 'cash') AND date >= '2026-11-01' AND date < '2026-12-01'`,
    );
    expect(total).toBe('9255100');
  });
});
