import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { todayIST } from '../domain/dates';
import * as hh from '../domain/household';
import type { AppState, Entry, ISODate } from '../domain/types';
import type { Store } from '../storage/store';
import { AppContext, type AppActions, type AppContextValue } from './appContext';

interface Props {
  store: Store;
  today?: () => ISODate;
  children: ReactNode;
}

export function AppProvider({ store, today = todayIST, children }: Props) {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  // The latest state, so actions can read it synchronously (e.g. addCategory returns an id).
  const ref = useRef<AppState | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    store.load().then((s) => {
      if (!alive) return;
      ref.current = s;
      setState(s);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [store]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const commit = useCallback(
    (next: AppState | null) => {
      ref.current = next;
      setState(next);
      void (next ? store.save(next) : store.clear());
    },
    [store],
  );

  const actions = useMemo<AppActions>(() => {
    const current = (): AppState => {
      if (!ref.current) throw new Error('No household on this device');
      return ref.current;
    };
    const withHousehold = (f: (h: AppState['household']) => AppState['household']) => {
      const s = current();
      commit({ ...s, household: f(s.household) });
    };
    return {
      createHousehold(input) {
        const { household, me } = hh.createHousehold(input);
        commit({ v: 1, household, me, lastMode: 'upi', entries: [] });
      },
      saveEntry(entry: Entry) {
        const s = current();
        const exists = s.entries.some((e) => e.id === entry.id);
        commit({
          ...s,
          entries: exists ? s.entries.map((e) => (e.id === entry.id ? entry : e)) : [...s.entries, entry],
          lastMode: entry.kind === 'expense' ? entry.mode : s.lastMode,
        });
      },
      deleteEntry(id) {
        const s = current();
        commit({ ...s, entries: s.entries.filter((e) => e.id !== id) });
      },
      addCategory(name) {
        const s = current();
        const existing = s.household.categories.find(
          (c) => c.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase(),
        );
        // Re-adding a hidden category's name shows it again instead of failing.
        if (existing?.hidden) {
          withHousehold((h) => hh.setCategoryHidden(h, existing.id, false));
          return existing.id;
        }
        const household = hh.addCategory(s.household, name);
        commit({ ...s, household });
        return household.categories[household.categories.length - 1].id;
      },
      renameCategory(id, name) {
        withHousehold((h) => hh.renameCategory(h, id, name));
      },
      setCategoryHidden(id, hidden) {
        withHousehold((h) => hh.setCategoryHidden(h, id, hidden));
      },
      newCode() {
        withHousehold((h) => hh.regenerateCode(h));
      },
      leaveHousehold() {
        commit(null);
      },
      showToast(message) {
        clearTimeout(toastTimer.current);
        setToast(message);
        toastTimer.current = setTimeout(() => setToast(''), 3500);
      },
    };
  }, [commit]);

  const value = useMemo<AppContextValue>(
    () => ({ state, loading, today, toast, actions }),
    [state, loading, today, toast, actions],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
