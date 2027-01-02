/**
 * Sen's database layer. Every function after joining takes a Device and only
 * touches rows of that device's household.
 */
import { createHash, randomBytes } from 'node:crypto';
import { closeWalletWithBalance } from '../../src/domain/closeWallet';
import * as hh from '../../src/domain/household';
import { HouseholdError, type CreateHouseholdInput, type IdMaker } from '../../src/domain/household';
import type { Category, Entry, Household, ISODate, Member, PaymentMode, Wallet, WalletKind } from '../../src/domain/types';
import { validateEntry } from '../../src/domain/validate';
import { pgCode, type Sql } from './sql';

/** Wrong codes allowed per network per hour before joining is paused. */
export const MAX_WRONG_CODES = 10;

export class NotFoundError extends Error {
  constructor(message = 'Not found.') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class TooManyAttemptsError extends Error {
  constructor() {
    super('Too many wrong codes. Try again in an hour.');
    this.name = 'TooManyAttemptsError';
  }
}

export interface Device {
  householdId: string;
  memberId: string;
  tokenHash: string;
}

/** What a phone needs to show the household. */
export interface Snapshot {
  household: Household;
  me: string;
  entries: Entry[];
}

export interface JoinInfo {
  householdName: string;
  members: Member[];
}

export type JoinAs = { memberId: string } | { name: string };

export const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

const newToken = () => randomBytes(32).toString('base64url');

const UNIQUE_VIOLATION = '23505';
const isCodeClash = (e: unknown) =>
  pgCode(e) === UNIQUE_VIOLATION && String((e as { constraint?: string }).constraint ?? (e as Error).message).includes('code');

/** Retry `fn` while it fails only because the random join code was already taken. */
async function retryOnCodeClash<R>(fn: (attempt: number) => Promise<R>): Promise<R> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (e) {
      if (!isCodeClash(e) || attempt >= 8) throw e;
    }
  }
}

// ---------- reading ----------

async function readHousehold(sql: Sql, householdId: string): Promise<Household> {
  const [h] = await sql.query<{ name: string; code: string }>('SELECT name, code FROM households WHERE id = $1', [householdId]);
  if (!h) throw new NotFoundError('That household no longer exists.');
  const members = await sql.query<{ id: string; name: string; joined: boolean }>(
    'SELECT id, name, joined FROM members WHERE household_id = $1 ORDER BY position',
    [householdId],
  );
  const categories = await sql.query<{ id: string; name: string; hidden: boolean }>(
    'SELECT id, name, hidden FROM categories WHERE household_id = $1 ORDER BY position',
    [householdId],
  );
  const wallets = await sql.query<{ id: string; name: string; kind: WalletKind; closed: boolean }>(
    'SELECT id, name, kind, closed FROM wallets WHERE household_id = $1 ORDER BY position',
    [householdId],
  );
  return {
    name: h.name,
    code: h.code,
    members: members.map((m): Member => ({ id: m.id, name: m.name, joined: m.joined })),
    categories: categories.map((c): Category => ({ id: c.id, name: c.name, hidden: c.hidden })),
    wallets: wallets.map((w): Wallet => ({ id: w.id, name: w.name, kind: w.kind, closed: w.closed })),
  };
}

interface EntryRow {
  [key: string]: unknown;
  id: string;
  kind: Entry['kind'];
  date: string;
  amount_paise: string | number | bigint;
  by_member: string;
  cat: string | null;
  mode: PaymentMode | null;
  from_wallet: string | null;
  to_wallet: string | null;
  note: string | null;
  created_at: string | number | bigint;
}

function rowToEntry(r: EntryRow): Entry {
  const base = {
    id: r.id,
    date: r.date,
    amount: Number(r.amount_paise),
    by: r.by_member,
    createdAt: Number(r.created_at),
    ...(r.note ? { note: r.note } : {}),
  };
  if (r.kind === 'expense') return { ...base, kind: 'expense', cat: r.cat!, mode: r.mode!, from: r.from_wallet! };
  if (r.kind === 'move') return { ...base, kind: 'move', from: r.from_wallet!, to: r.to_wallet! };
  return { ...base, kind: 'contribution', ...(r.to_wallet === 'cash' ? { to: 'cash' as const } : {}) };
}

export async function loadEntries(sql: Sql, householdId: string): Promise<Entry[]> {
  const rows = await sql.query<EntryRow>(
    `SELECT id, kind, date::text AS date, amount_paise::text AS amount_paise, by_member, cat, mode, from_wallet,
            to_wallet, note, created_at::text AS created_at
       FROM entries WHERE household_id = $1 ORDER BY date, created_at, id`,
    [householdId],
  );
  return rows.map(rowToEntry);
}

export async function loadSnapshot(sql: Sql, device: Device): Promise<Snapshot> {
  return {
    household: await readHousehold(sql, device.householdId),
    me: device.memberId,
    entries: await loadEntries(sql, device.householdId),
  };
}

// ---------- devices ----------

async function addDevice(sql: Sql, householdId: string, memberId: string): Promise<{ token: string; device: Device }> {
  const token = newToken();
  const tokenHash = sha256(token);
  await sql.query('INSERT INTO devices (token_hash, household_id, member_id) VALUES ($1, $2, $3)', [
    tokenHash,
    householdId,
    memberId,
  ]);
  return { token, device: { householdId, memberId, tokenHash } };
}

/** The device a token belongs to, or null if the token is unknown or was revoked. */
export async function deviceFromToken(sql: Sql, token: string): Promise<Device | null> {
  if (!token || token.length > 100) return null;
  const tokenHash = sha256(token);
  const [d] = await sql.query<{ household_id: string; member_id: string }>(
    'UPDATE devices SET last_seen = now() WHERE token_hash = $1 RETURNING household_id, member_id',
    [tokenHash],
  );
  return d ? { householdId: d.household_id, memberId: d.member_id, tokenHash } : null;
}

/** Sign this device out. The household stays for everyone else. */
export async function revokeDevice(sql: Sql, device: Device): Promise<void> {
  await sql.query('DELETE FROM devices WHERE token_hash = $1', [device.tokenHash]);
}

// ---------- creating and joining ----------

export async function createHousehold(
  sql: Sql,
  input: CreateHouseholdInput,
  opts: { makeId?: IdMaker; random?: () => number } = {},
): Promise<{ token: string; snapshot: Snapshot }> {
  // Validates names and the member limit; throws HouseholdError.
  const made = hh.createHousehold(input, opts.makeId, opts.random);
  return retryOnCodeClash((attempt) =>
    sql.transaction(async (tx) => {
      // On a retry, the random code was taken: pick another.
      const code = attempt === 1 ? made.household.code : hh.newHouseholdCode(opts.random);
      const [{ id }] = await tx.query<{ id: string }>(
        'INSERT INTO households (name, code) VALUES ($1, $2) RETURNING id',
        [made.household.name, code],
      );
      for (const [i, m] of made.household.members.entries()) {
        await tx.query('INSERT INTO members (household_id, id, name, joined, position) VALUES ($1, $2, $3, $4, $5)', [
          id, m.id, m.name, m.joined, i,
        ]);
      }
      for (const [i, c] of made.household.categories.entries()) {
        await tx.query('INSERT INTO categories (household_id, id, name, hidden, position) VALUES ($1, $2, $3, $4, $5)', [
          id, c.id, c.name, c.hidden, i,
        ]);
      }
      for (const [i, w] of made.household.wallets.entries()) await insertWallet(tx, id, w, i);
      const { token, device } = await addDevice(tx, id, made.me);
      return { token, snapshot: await loadSnapshot(tx, device) };
    }),
  );
}

/**
 * Find the household for a join code. Wrong codes are counted per network
 * (a hash of the caller's IP); after MAX_WRONG_CODES in an hour, every
 * attempt from there is refused for the rest of the hour.
 */
async function householdForCode(sql: Sql, rawCode: string, ipHash: string): Promise<string> {
  const [{ n }] = await sql.query<{ n: string | number }>(
    "SELECT count(*) AS n FROM join_attempts WHERE ip_hash = $1 AND at > now() - interval '1 hour'",
    [ipHash],
  );
  if (Number(n) >= MAX_WRONG_CODES) throw new TooManyAttemptsError();

  const code = String(rawCode ?? '').replace(/\s/g, '');
  const [h] = /^\d{6}$/.test(code)
    ? await sql.query<{ id: string }>('SELECT id FROM households WHERE code = $1', [code])
    : [];
  if (!h) {
    await sql.query("DELETE FROM join_attempts WHERE ip_hash = $1 AND at < now() - interval '1 day'", [ipHash]);
    await sql.query('INSERT INTO join_attempts (ip_hash) VALUES ($1)', [ipHash]);
    throw new NotFoundError('No household has that code. Check it with the person who shared it.');
  }
  return h.id;
}

/** The household name and member names for a code, so the person can pick who they are. */
export async function lookupCode(sql: Sql, code: string, ipHash: string): Promise<JoinInfo> {
  const id = await householdForCode(sql, code, ipHash);
  const h = await readHousehold(sql, id);
  return { householdName: h.name, members: h.members };
}

/** Join with a code, as an existing member or as a new one. Returns this device's secret token. */
export async function joinHousehold(
  sql: Sql,
  code: string,
  as: JoinAs,
  ipHash: string,
  makeId?: IdMaker,
): Promise<{ token: string; snapshot: Snapshot }> {
  const householdId = await householdForCode(sql, code, ipHash);
  return sql.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM households WHERE id = $1 FOR UPDATE', [householdId]);
    let memberId: string;
    if ('memberId' in as) {
      const [m] = await tx.query<{ id: string }>(
        'UPDATE members SET joined = true WHERE household_id = $1 AND id = $2 RETURNING id',
        [householdId, as.memberId],
      );
      if (!m) throw new HouseholdError('That member is not in this household.');
      memberId = m.id;
    } else {
      const before = await readHousehold(tx, householdId);
      const after = hh.addMember(before, as.name, makeId); // validates name, limit, duplicates
      const m = after.members[after.members.length - 1];
      await tx.query(
        'INSERT INTO members (household_id, id, name, joined, position) VALUES ($1, $2, $3, true, $4)',
        [householdId, m.id, m.name, after.members.length - 1],
      );
      memberId = m.id;
    }
    const { token, device } = await addDevice(tx, householdId, memberId);
    return { token, snapshot: await loadSnapshot(tx, device) };
  });
}

// ---------- entries ----------

async function writeEntry(sql: Sql, householdId: string, e: Entry): Promise<void> {
  await sql.query(
    `INSERT INTO entries (household_id, id, kind, date, amount_paise, by_member, cat, mode, from_wallet, to_wallet, note, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     ON CONFLICT (household_id, id) DO UPDATE SET
       kind = EXCLUDED.kind, date = EXCLUDED.date, amount_paise = EXCLUDED.amount_paise,
       by_member = EXCLUDED.by_member, cat = EXCLUDED.cat, mode = EXCLUDED.mode, from_wallet = EXCLUDED.from_wallet,
       to_wallet = EXCLUDED.to_wallet, note = EXCLUDED.note, updated_at = now()`,
    [
      householdId,
      e.id,
      e.kind,
      e.date,
      e.amount,
      e.by,
      e.kind === 'expense' ? e.cat : null,
      e.kind === 'expense' ? e.mode : null,
      e.kind === 'contribution' ? null : e.from,
      e.kind === 'move' ? e.to : e.kind === 'contribution' ? (e.to ?? null) : null,
      e.note ?? null,
      e.createdAt,
    ],
  );
}

/**
 * Add or replace an entry. Validated with the same rules as the add/edit form,
 * against the household's current entries. The household row is locked, so
 * two phones moving money at once can't both spend the same balance.
 */
export async function saveEntry(sql: Sql, device: Device, raw: unknown, today: ISODate): Promise<Entry> {
  return sql.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM households WHERE id = $1 FOR UPDATE', [device.householdId]);
    const household = await readHousehold(tx, device.householdId);
    const entries = await loadEntries(tx, device.householdId);
    const result = validateEntry(raw, household, entries, today);
    if (!result.ok) throw new HouseholdError(result.error);
    await writeEntry(tx, device.householdId, result.entry);
    return result.entry;
  });
}

/**
 * Save several new entries at once (Sen's "Save all"): one transaction, every
 * entry checked with validateEntry against the household's entries plus the
 * ones before it in the batch. Any invalid entry → HouseholdError, nothing saved.
 */
export async function saveEntries(sql: Sql, device: Device, raws: readonly unknown[], today: ISODate): Promise<Entry[]> {
  return sql.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM households WHERE id = $1 FOR UPDATE', [device.householdId]);
    const household = await readHousehold(tx, device.householdId);
    const entries = await loadEntries(tx, device.householdId);
    const saved: Entry[] = [];
    const ids = new Set<string>();
    for (const raw of raws) {
      const result = validateEntry(raw, household, [...entries, ...saved], today);
      if (!result.ok) throw new HouseholdError(result.error);
      if (ids.has(result.entry.id)) throw new HouseholdError('Two entries have the same id.');
      ids.add(result.entry.id);
      saved.push(result.entry);
    }
    for (const entry of saved) await writeEntry(tx, device.householdId, entry);
    return saved;
  });
}

/** Returns false if this household has no such entry (e.g. someone else already deleted it). */
export async function deleteEntry(sql: Sql, device: Device, id: string): Promise<boolean> {
  const rows = await sql.query('DELETE FROM entries WHERE household_id = $1 AND id = $2 RETURNING id', [
    device.householdId,
    id,
  ]);
  return rows.length > 0;
}

// ---------- household settings ----------

async function insertWallet(sql: Sql, householdId: string, w: Wallet, position: number): Promise<void> {
  await sql.query('INSERT INTO wallets (household_id, id, name, kind, closed, position) VALUES ($1, $2, $3, $4, $5, $6)', [
    householdId, w.id, w.name, w.kind, w.closed, position,
  ]);
}

/**
 * Apply a domain change (src/domain/household.ts) to the household and save
 * what changed: categories, wallets and the code. Locks the household row so two
 * phones changing categories at once can't lose either change.
 */
async function updateHousehold(sql: Sql, device: Device, change: (h: Household) => Household): Promise<Household> {
  return retryOnCodeClash(() =>
    sql.transaction(async (tx) => {
      await tx.query('SELECT 1 FROM households WHERE id = $1 FOR UPDATE', [device.householdId]);
      const before = await readHousehold(tx, device.householdId);
      const after = change(before);
      if (after.code !== before.code) {
        await tx.query('UPDATE households SET code = $2 WHERE id = $1', [device.householdId, after.code]);
      }
      for (const [i, c] of after.categories.entries()) {
        const old = before.categories.find((x) => x.id === c.id);
        if (!old) {
          await tx.query(
            'INSERT INTO categories (household_id, id, name, hidden, position) VALUES ($1, $2, $3, $4, $5)',
            [device.householdId, c.id, c.name, c.hidden, i],
          );
        } else if (old.name !== c.name || old.hidden !== c.hidden) {
          await tx.query('UPDATE categories SET name = $3, hidden = $4 WHERE household_id = $1 AND id = $2', [
            device.householdId, c.id, c.name, c.hidden,
          ]);
        }
      }
      for (const [i, w] of after.wallets.entries()) {
        const old = before.wallets.find((x) => x.id === w.id);
        if (!old) await insertWallet(tx, device.householdId, w, i);
        else if (old.name !== w.name || old.closed !== w.closed) {
          await tx.query('UPDATE wallets SET name = $3, closed = $4 WHERE household_id = $1 AND id = $2', [
            device.householdId, w.id, w.name, w.closed,
          ]);
        }
      }
      return readHousehold(tx, device.householdId);
    }),
  );
}

/** Add a category, or show a hidden one again if the name matches. */
export function addCategory(sql: Sql, device: Device, name: string, makeId?: IdMaker) {
  return updateHousehold(sql, device, (h) => {
    const hiddenMatch = h.categories.find((c) => c.hidden && c.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
    return hiddenMatch ? hh.setCategoryHidden(h, hiddenMatch.id, false) : hh.addCategory(h, name, makeId);
  });
}

export function renameCategory(sql: Sql, device: Device, id: string, name: string) {
  return updateHousehold(sql, device, (h) => hh.renameCategory(h, id, name));
}

export function setCategoryHidden(sql: Sql, device: Device, id: string, hidden: boolean) {
  return updateHousehold(sql, device, (h) => hh.setCategoryHidden(h, id, hidden));
}

/** A new join code. The old one stops working; phones that already joined keep access. */
export function regenerateCode(sql: Sql, device: Device) {
  return updateHousehold(sql, device, (h) => hh.regenerateCode(h));
}

// ---------- wallets ----------

/** Make a reserved wallet, e.g. Travel. */
export function addWallet(sql: Sql, device: Device, name: string, makeId?: IdMaker) {
  return updateHousehold(sql, device, (h) => hh.addWallet(h, name, makeId));
}

export function renameWallet(sql: Sql, device: Device, id: string, name: string) {
  return updateHousehold(sql, device, (h) => hh.renameWallet(h, id, name));
}

/**
 * Close a reserved wallet. Any money left in it moves to the wallet `to` (or a
 * shortfall is covered from it) as a move dated today, then the wallet closes.
 * Returns the whole household and its entries, since both changed.
 */
export async function closeWallet(
  sql: Sql,
  device: Device,
  id: string,
  to: string | null,
  today: ISODate,
  makeId: IdMaker = hh.newId,
): Promise<Snapshot> {
  return sql.transaction(async (tx) => {
    await tx.query('SELECT 1 FROM households WHERE id = $1 FOR UPDATE', [device.householdId]);
    const household = await readHousehold(tx, device.householdId);
    const entries = await loadEntries(tx, device.householdId);
    const state = { v: 1 as const, household, me: device.memberId, lastMode: 'upi' as const, entries };
    const { household: after, entry } = closeWalletWithBalance(state, id, to, today, { id: makeId(), createdAt: Date.now() });
    if (entry) await writeEntry(tx, device.householdId, entry);
    await updateHousehold(tx, device, () => after);
    return loadSnapshot(tx, device);
  });
}
