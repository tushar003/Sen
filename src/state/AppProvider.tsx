import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { todayIST } from '../domain/dates';
import { HouseholdError } from '../domain/household';
import type { AppState, Household, ISODate } from '../domain/types';
import { SignedOutError, type Store } from '../storage/store';
import { ActionFailed, AppContext, type AppActions, type AppContextValue, type SavedTick, type Toast, type ToastAction } from './appContext';

interface Props {
  store: Store;
  today?: () => ISODate;
  /** How often to fetch other members' changes while the app is visible. 0 turns it off. */
  refreshMs?: number;
  children: ReactNode;
}

export const SAVE_FAILED = 'Couldn’t save — check your connection.';
/** How long the saved tick stays; its CSS animation (pop, draw, fade) fits inside this. */
export const SAVED_TICK_MS = 1200;

export function AppProvider({ store, today = todayIST, refreshMs = 30_000, children }: Props) {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState<Toast | null>(null);
  const [saved, setSaved] = useState<SavedTick | null>(null);
  // The latest state, so actions can read it synchronously.
  const ref = useRef<AppState | null>(null);
  // Bumped by every change this phone makes, so a refresh that started earlier can't undo it.
  const changeCount = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const commit = useCallback((next: AppState | null) => {
    changeCount.current++;
    ref.current = next;
    setState(next);
  }, []);

  /** A toast with an action (Undo) stays a little longer, so there's time to tap it. */
  const showToast = useCallback((message: string, action?: ToastAction) => {
    clearTimeout(toastTimer.current);
    setToast({ message, action });
    toastTimer.current = setTimeout(() => setToast(null), action ? 6000 : 3500);
  }, []);

  /** The tick replaces any toast still showing, e.g. an earlier "Couldn’t save". */
  const showSaved = useCallback((message: string) => {
    clearTimeout(toastTimer.current);
    setToast(null);
    clearTimeout(savedTimer.current);
    setSaved((prev) => ({ id: (prev?.id ?? 0) + 1, message }));
    savedTimer.current = setTimeout(() => setSaved(null), SAVED_TICK_MS);
  }, []);

  const refresh = useCallback(async () => {
    const started = changeCount.current;
    const next = await store.load();
    if (changeCount.current !== started) return; // a change landed meanwhile; the next refresh will catch up
    ref.current = next;
    setState(next);
  }, [store]);

  // First load.
  useEffect(() => {
    let alive = true;
    refresh()
      .catch((e: unknown) => alive && setLoadError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [refresh]);

  // Keep up with other phones: when the app comes back to the front, and every so often while visible.
  useEffect(() => {
    const quietly = () => {
      if (document.visibilityState === 'visible' && ref.current) refresh().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', quietly);
    window.addEventListener('focus', quietly);
    const timer = refreshMs > 0 ? setInterval(quietly, refreshMs) : undefined;
    return () => {
      document.removeEventListener('visibilitychange', quietly);
      window.removeEventListener('focus', quietly);
      clearInterval(timer);
    };
  }, [refresh, refreshMs]);

  useEffect(
    () => () => {
      clearTimeout(toastTimer.current);
      clearTimeout(savedTimer.current);
    },
    [],
  );

  const actions = useMemo<AppActions>(() => {
    const current = (): AppState => {
      if (!ref.current) throw new HouseholdError('No household on this phone.');
      return ref.current;
    };

    /** Run a server call; turn failures into either a form message or a toast (none when `quiet`). */
    async function guard<T>(f: () => Promise<T>, quiet = false): Promise<T> {
      try {
        return await f();
      } catch (e) {
        if (e instanceof HouseholdError) throw e;
        if (e instanceof SignedOutError) {
          commit(null);
          showToast('This phone was signed out. Join again with the household code.');
          throw new ActionFailed(e.message);
        }
        if (quiet) throw e;
        showToast(SAVE_FAILED);
        throw new ActionFailed(e instanceof Error ? e.message : String(e));
      }
    }

    const setHousehold = (household: Household) => {
      const s = current();
      commit({ ...s, household });
    };

    const api: AppActions = {
      async createHousehold(input) {
        commit(await guard(() => store.createHousehold(input)));
      },
      lookupCode: (code) => guard(() => store.lookupCode(code)),
      async join(code, as) {
        commit(await guard(() => store.join(code, as)));
      },
      async saveEntry(entry) {
        await guard(() => store.saveEntry(entry));
        const s = current();
        const exists = s.entries.some((e) => e.id === entry.id);
        const lastMode = entry.kind === 'expense' ? entry.mode : s.lastMode;
        if (lastMode !== s.lastMode) await store.setLastMode(lastMode);
        commit({
          ...s,
          entries: exists ? s.entries.map((e) => (e.id === entry.id ? entry : e)) : [...s.entries, entry],
          lastMode,
        });
      },
      async saveEntries(entries) {
        await guard(() => store.saveEntries(entries), true);
        const s = current();
        const ids = new Set(entries.map((e) => e.id));
        commit({ ...s, entries: [...s.entries.filter((e) => !ids.has(e.id)), ...entries] });
      },
      async botStatus() {
        try {
          return await store.botStatus();
        } catch {
          return { screenshots: false };
        }
      },
      readScreenshot: (dataUrl) => guard(() => store.readScreenshot(dataUrl), true),
      async deleteEntry(id) {
        await guard(() => store.deleteEntry(id));
        const s = current();
        commit({ ...s, entries: s.entries.filter((e) => e.id !== id) });
      },
      async removeEntry(entry) {
        await api.deleteEntry(entry.id);
        showToast('Entry deleted', {
          label: 'Undo',
          run: () => {
            clearTimeout(toastTimer.current);
            setToast(null);
            api.saveEntry(entry).then(
              () => showToast('Entry restored'),
              // A connection failure has already shown its own toast.
              (e: unknown) => e instanceof HouseholdError && showToast(`Couldn’t restore it: ${e.message}`),
            );
          },
        });
      },
      async addCategory(name) {
        const household = await guard(() => store.addCategory(name));
        setHousehold(household);
        const key = name.trim().toLocaleLowerCase();
        const cat = household.categories.find((c) => c.name.toLocaleLowerCase() === key);
        if (!cat) throw new ActionFailed('Category missing after adding it');
        return cat.id;
      },
      async renameCategory(id, name) {
        setHousehold(await guard(() => store.renameCategory(id, name)));
      },
      async setCategoryHidden(id, hidden) {
        setHousehold(await guard(() => store.setCategoryHidden(id, hidden)));
      },
      async newCode() {
        setHousehold(await guard(() => store.newCode()));
      },
      async addWallet(name) {
        const before = new Set(current().household.wallets.map((w) => w.id));
        const household = await guard(() => store.addWallet(name));
        setHousehold(household);
        const made = household.wallets.find((w) => !before.has(w.id));
        if (!made) throw new ActionFailed('Wallet missing after adding it');
        return made.id;
      },
      async renameWallet(id, name) {
        setHousehold(await guard(() => store.renameWallet(id, name)));
      },
      async closeWallet(id, to) {
        const { household, entries } = await guard(() => store.closeWallet(id, to));
        commit({ ...current(), household, entries });
      },
      async leaveHousehold() {
        await guard(() => store.leave());
        commit(null);
      },
      refresh,
      showToast,
      showSaved,
    };
    return api;
  }, [commit, refresh, showToast, showSaved, store]);

  const value = useMemo<AppContextValue>(
    () => ({ state, loading, loadError, today, toast, saved, actions }),
    [state, loading, loadError, today, toast, saved, actions],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
