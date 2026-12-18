import type { AppState } from '../domain/types';
import type { Store } from './store';

/** In-memory store for tests. Saves a deep copy so callers can't mutate what is "on disk". */
export function createMemoryStore(initial: AppState | null = null): Store {
  let saved: string | null = initial ? JSON.stringify(initial) : null;
  return {
    async load() {
      return saved === null ? null : (JSON.parse(saved) as AppState);
    },
    async save(state: AppState) {
      saved = JSON.stringify(state);
    },
    async clear() {
      saved = null;
    },
  };
}
