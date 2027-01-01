import { closeWalletWithBalance } from '../domain/closeWallet';
import { todayIST } from '../domain/dates';
import { validateEntry } from '../domain/validate';
import * as hh from '../domain/household';
import { HouseholdError } from '../domain/household';
import type { AppState, Household, ISODate } from '../domain/types';
import type { Store } from './store';

const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/**
 * In-memory stand-in for Sen's server, for the React tests. Applies the same
 * domain rules as the server. `joinable` is a household another phone created,
 * which this phone can join with its code.
 */
export function createMemoryStore(
  initial: AppState | null = null,
  joinable: AppState | null = null,
  today: () => ISODate = todayIST,
): Store {
  let saved: AppState | null = initial ? copy(initial) : null;

  const current = (): AppState => {
    if (!saved) throw new HouseholdError('No household on this phone.');
    return saved;
  };
  const updateHousehold = async (f: (h: Household) => Household) => {
    const s = current();
    s.household = f(s.household);
    return copy(s.household);
  };
  const findJoinable = (code: string) => {
    if (!joinable || code.replace(/\s/g, '') !== joinable.household.code) {
      throw new HouseholdError('No household has that code. Check it with the person who shared it.');
    }
    return joinable;
  };

  return {
    async load() {
      return saved && copy(saved);
    },
    async createHousehold(input) {
      const { household, me } = hh.createHousehold(input);
      saved = { v: 1, household, me, lastMode: saved?.lastMode ?? 'upi', entries: [] };
      return copy(saved);
    },
    async lookupCode(code) {
      const j = findJoinable(code);
      return { householdName: j.household.name, members: copy(j.household.members) };
    },
    async join(code, as) {
      const j = copy(findJoinable(code));
      let me: string;
      if ('memberId' in as) {
        if (!j.household.members.some((m) => m.id === as.memberId)) throw new HouseholdError('That member is not in this household.');
        me = as.memberId;
      } else {
        j.household = hh.addMember(j.household, as.name);
        me = j.household.members[j.household.members.length - 1].id;
      }
      j.household.members = j.household.members.map((m) => (m.id === me ? { ...m, joined: true } : m));
      saved = { ...j, me, lastMode: 'upi' };
      return copy(saved);
    },
    async saveEntry(raw) {
      const s = current();
      // The same check the server runs, so tests see the server's refusals.
      const result = validateEntry(raw, s.household, s.entries, today());
      if (!result.ok) throw new HouseholdError(result.error);
      const entry = result.entry;
      const i = s.entries.findIndex((e) => e.id === entry.id);
      if (i >= 0) s.entries[i] = copy(entry);
      else s.entries.push(copy(entry));
    },
    async deleteEntry(id) {
      const s = current();
      s.entries = s.entries.filter((e) => e.id !== id);
    },
    addCategory: (name) =>
      updateHousehold((h) => {
        const hidden = h.categories.find((c) => c.hidden && c.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
        return hidden ? hh.setCategoryHidden(h, hidden.id, false) : hh.addCategory(h, name);
      }),
    renameCategory: (id, name) => updateHousehold((h) => hh.renameCategory(h, id, name)),
    setCategoryHidden: (id, hidden) => updateHousehold((h) => hh.setCategoryHidden(h, id, hidden)),
    newCode: () => updateHousehold((h) => hh.regenerateCode(h)),
    addWallet: (name) => updateHousehold((h) => hh.addWallet(h, name)),
    renameWallet: (id, name) => updateHousehold((h) => hh.renameWallet(h, id, name)),
    async closeWallet(id, to) {
      const s = current();
      const { household, entry } = closeWalletWithBalance(s, id, to, today(), { id: hh.newId(), createdAt: Date.now() });
      s.household = household;
      if (entry) s.entries.push(entry);
      return copy({ household: s.household, entries: s.entries });
    },
    async setLastMode(mode) {
      if (saved) saved.lastMode = mode;
    },
    async leave() {
      saved = null;
    },
  };
}
