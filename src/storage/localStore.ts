import type { AppState } from '../domain/types';
import { isAppState, type Store } from './store';

export const STORAGE_KEY = 'sen-v1';

/** Keeps the app state as JSON in the browser's localStorage. */
export function createLocalStore(storage: Storage = window.localStorage, key = STORAGE_KEY): Store {
  return {
    async load() {
      const raw = storage.getItem(key);
      if (raw === null) return null;
      try {
        const parsed: unknown = JSON.parse(raw);
        return isAppState(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },
    async save(state: AppState) {
      storage.setItem(key, JSON.stringify(state));
    },
    async clear() {
      storage.removeItem(key);
    },
  };
}
