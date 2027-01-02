import { HouseholdError } from '../domain/household';
import { PAYMENT_MODES, type AppState, type Entry, type Household, type PaymentMode } from '../domain/types';
import { ConnectionError, SignedOutError, type JoinAs, type JoinInfo, type Store } from './store';

/** This phone's sign-in to its household, kept in localStorage. */
export const SESSION_KEY = 'sen-session-v1';
/** Where Sen kept everything before the database (v1). Removed on first run; the user chose to start fresh. */
export const LEGACY_KEY = 'sen-v1';

interface Session {
  token: string;
  lastMode: PaymentMode;
}

interface Snapshot {
  household: Household;
  me: string;
  entries: Entry[];
}

type Fetch = typeof fetch;

/** Talks to Sen's API (server/api.ts) at `${base}/api`. */
export function createApiStore({
  storage = window.localStorage,
  fetchFn = (...args) => fetch(...args),
  base = '',
}: { storage?: Storage; fetchFn?: Fetch; base?: string } = {}): Store {
  storage.removeItem(LEGACY_KEY);

  const readSession = (): Session | null => {
    try {
      const s = JSON.parse(storage.getItem(SESSION_KEY) ?? 'null') as Partial<Session> | null;
      if (!s || typeof s.token !== 'string') return null;
      const lastMode = PAYMENT_MODES.includes(s.lastMode as PaymentMode) ? (s.lastMode as PaymentMode) : 'upi';
      return { token: s.token, lastMode };
    } catch {
      return null;
    }
  };
  const writeSession = (s: Session | null) =>
    s ? storage.setItem(SESSION_KEY, JSON.stringify(s)) : storage.removeItem(SESSION_KEY);

  async function request<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (auth) {
      const s = readSession();
      if (!s) throw new SignedOutError();
      headers.authorization = `Bearer ${s.token}`;
    }
    let res: Response;
    try {
      res = await fetchFn(`${base}/api${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ConnectionError();
    }
    const text = await res.text().catch(() => '');
    let data: { error?: string } & Record<string, unknown> = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      // Not JSON: e.g. a proxy error page.
    }
    if (res.ok) return data as T;
    if (res.status === 401) {
      writeSession(null);
      throw new SignedOutError();
    }
    if (res.status >= 400 && res.status < 500 && typeof data.error === 'string') throw new HouseholdError(data.error);
    throw new ConnectionError('Sen’s server had a problem. Try again.');
  }

  const toState = (snap: Snapshot): AppState => ({
    v: 1,
    household: snap.household,
    me: snap.me,
    entries: snap.entries,
    lastMode: readSession()?.lastMode ?? 'upi',
  });

  const signIn = (r: { token: string; snapshot: Snapshot }) => {
    writeSession({ token: r.token, lastMode: readSession()?.lastMode ?? 'upi' });
    return toState(r.snapshot);
  };

  const householdOf = (r: { household: Household }) => r.household;

  return {
    async load() {
      if (!readSession()) return null;
      try {
        return toState(await request<Snapshot>('GET', '/state'));
      } catch (e) {
        if (e instanceof SignedOutError) return null;
        throw e;
      }
    },
    async createHousehold(input) {
      return signIn(await request('POST', '/households', input, false));
    },
    lookupCode: (code) => request<JoinInfo>('POST', '/join/lookup', { code }, false),
    async join(code, as: JoinAs) {
      return signIn(await request('POST', '/join', { code, ...as }, false));
    },
    async saveEntry(entry) {
      await request('PUT', `/entries/${encodeURIComponent(entry.id)}`, entry);
    },
    async saveEntries(entries) {
      await request('POST', '/entries/batch', { entries });
    },
    botStatus: () => request<{ screenshots: boolean }>('GET', '/bot/status'),
    readScreenshot: (image) => request('POST', '/bot/read', { image }),
    async deleteEntry(id) {
      // Succeeds even if another phone already deleted it.
      await request('DELETE', `/entries/${encodeURIComponent(id)}`);
    },
    addCategory: async (name) => householdOf(await request('POST', '/categories', { name })),
    renameCategory: async (id, name) =>
      householdOf(await request('PATCH', `/categories/${encodeURIComponent(id)}`, { name })),
    setCategoryHidden: async (id, hidden) =>
      householdOf(await request('PATCH', `/categories/${encodeURIComponent(id)}`, { hidden })),
    newCode: async () => householdOf(await request('POST', '/code')),
    addWallet: async (name) => householdOf(await request('POST', '/wallets', { name })),
    renameWallet: async (id, name) => householdOf(await request('PATCH', `/wallets/${encodeURIComponent(id)}`, { name })),
    async closeWallet(id, to) {
      const snap = await request<Snapshot>('POST', `/wallets/${encodeURIComponent(id)}/close`, { to });
      return { household: snap.household, entries: snap.entries };
    },
    async setLastMode(mode) {
      const s = readSession();
      if (s) writeSession({ ...s, lastMode: mode });
    },
    async leave() {
      try {
        await request('POST', '/leave');
      } catch (e) {
        if (!(e instanceof SignedOutError)) throw e;
      }
      writeSession(null);
    },
  };
}
