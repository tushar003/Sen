import type { AppState } from '../domain/types';

/**
 * Where the app keeps its data. v1 uses the browser (localStore); a Supabase
 * implementation can replace it later without touching the UI. Methods are async
 * so that swap needs no changes in callers.
 */
export interface Store {
  /** The saved state, or null if there is none or it can't be read. */
  load(): Promise<AppState | null>;
  save(state: AppState): Promise<void>;
  clear(): Promise<void>;
}

/** Accept only data this version understands. */
export function isAppState(value: unknown): value is AppState {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<AppState>;
  return (
    v.v === 1 &&
    typeof v.me === 'string' &&
    typeof v.household === 'object' &&
    v.household !== null &&
    Array.isArray(v.household.members) &&
    Array.isArray(v.household.categories) &&
    Array.isArray(v.entries)
  );
}
