/**
 * Sen's HTTP API: a plain router over web Request/Response, so it runs the
 * same in a Netlify Function and in Jest. All data access goes through repo.ts.
 */
import { todayIST } from '../src/domain/dates';
import { HouseholdError } from '../src/domain/household';
import type { ISODate } from '../src/domain/types';
import * as repo from './db/repo';
import type { Sql } from './db/sql';

export interface ApiDeps {
  sql: Sql;
  today?: () => ISODate;
  /** Where errors that aren't the caller's fault are reported. */
  log?: (message: string, error: unknown) => void;
}

const MAX_BODY_BYTES = 64 * 1024;

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const noContent = () => new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) throw new HttpError(413, 'That request is too large.');
  if (!text) return {};
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'That request is not valid JSON.');
  }
}

/** A hash of the caller's IP, for limiting wrong join codes. Netlify sets the first header. */
function callerHash(req: Request): string {
  const ip =
    req.headers.get('x-nf-client-connection-ip') ??
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown';
  return repo.sha256(`sen-join:${ip}`);
}

async function requireDevice(req: Request, sql: Sql): Promise<repo.Device> {
  const auth = req.headers.get('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const device = token ? await repo.deviceFromToken(sql, token) : null;
  if (!device) throw new HttpError(401, 'This phone is signed out of the household. Join again with the code.');
  return device;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

export async function handle(req: Request, deps: ApiDeps): Promise<Response> {
  const { sql } = deps;
  const today = deps.today ?? (() => todayIST());
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  try {
    let parts: string[];
    try {
      parts = path.split('/').filter(Boolean).map(decodeURIComponent);
    } catch {
      throw new HttpError(400, 'That address is not valid.');
    }
    // --- public: create and join ---
    if (path === '/households' && method === 'POST') {
      const b = await readJson(req);
      const others = Array.isArray(b.otherNames) ? b.otherNames.map(str) : [];
      const { token, snapshot } = await repo.createHousehold(sql, {
        householdName: str(b.householdName),
        myName: str(b.myName),
        otherNames: others,
      });
      return json(201, { token, snapshot });
    }
    if (path === '/join/lookup' && method === 'POST') {
      const b = await readJson(req);
      return json(200, await repo.lookupCode(sql, str(b.code), callerHash(req)));
    }
    if (path === '/join' && method === 'POST') {
      const b = await readJson(req);
      const as: repo.JoinAs = typeof b.memberId === 'string' ? { memberId: b.memberId } : { name: str(b.name) };
      const { token, snapshot } = await repo.joinHousehold(sql, str(b.code), as, callerHash(req));
      return json(200, { token, snapshot });
    }

    // --- everything else needs a joined phone ---
    const device = await requireDevice(req, sql);

    if (path === '/state' && method === 'GET') {
      return json(200, await repo.loadSnapshot(sql, device));
    }
    if (parts[0] === 'entries' && parts.length === 2) {
      const id = parts[1];
      if (method === 'PUT') {
        const b = await readJson(req);
        if (b.id !== id) throw new HttpError(400, 'The entry id does not match the address.');
        return json(200, { entry: await repo.saveEntry(sql, device, b, today()) });
      }
      if (method === 'DELETE') {
        // Already gone (another phone deleted it) is still a success, and stays
        // a 204: Netlify retries a function's 404 as …/index.html, ….html, ….htm.
        await repo.deleteEntry(sql, device, id);
        return noContent();
      }
    }
    if (path === '/categories' && method === 'POST') {
      const b = await readJson(req);
      return json(200, { household: await repo.addCategory(sql, device, str(b.name)) });
    }
    if (parts[0] === 'categories' && parts.length === 2 && method === 'PATCH') {
      const b = await readJson(req);
      let household;
      if (typeof b.name === 'string') household = await repo.renameCategory(sql, device, parts[1], b.name);
      if (typeof b.hidden === 'boolean') household = await repo.setCategoryHidden(sql, device, parts[1], b.hidden);
      if (!household) throw new HttpError(400, 'Nothing to change.');
      return json(200, { household });
    }
    if (path === '/wallets' && method === 'POST') {
      const b = await readJson(req);
      return json(200, { household: await repo.addWallet(sql, device, str(b.name)) });
    }
    if (parts[0] === 'wallets' && parts.length === 2 && method === 'PATCH') {
      const b = await readJson(req);
      if (typeof b.name !== 'string') throw new HttpError(400, 'Nothing to change.');
      return json(200, { household: await repo.renameWallet(sql, device, parts[1], b.name) });
    }
    if (parts[0] === 'wallets' && parts.length === 3 && parts[2] === 'close' && method === 'POST') {
      const b = await readJson(req);
      const to = typeof b.to === 'string' ? b.to : null;
      return json(200, await repo.closeWallet(sql, device, parts[1], to, today()));
    }
    if (path === '/code' && method === 'POST') {
      return json(200, { household: await repo.regenerateCode(sql, device) });
    }
    if (path === '/leave' && method === 'POST') {
      await repo.revokeDevice(sql, device);
      return noContent();
    }
    throw new HttpError(404, 'No such address.');
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message });
    if (e instanceof HouseholdError) return json(400, { error: e.message });
    // 400, not 404: Netlify treats a function's 404 as "try the static fallbacks".
    if (e instanceof repo.NotFoundError) return json(400, { error: e.message });
    if (e instanceof repo.TooManyAttemptsError) return json(429, { error: e.message });
    (deps.log ?? console.error)('Sen API error', e);
    return json(500, { error: 'Something went wrong on the server. Try again.' });
  }
}
