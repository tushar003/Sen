import { createContext, useContext } from 'react';
import type { CreateHouseholdInput } from '../domain/household';
import type { AppState, Entry, ISODate } from '../domain/types';

export interface AppActions {
  /** Create the household on this device. Throws HouseholdError for bad input. */
  createHousehold(input: CreateHouseholdInput): void;
  saveEntry(entry: Entry): void;
  deleteEntry(id: string): void;
  /** Returns the new category's id. Throws HouseholdError for bad input. */
  addCategory(name: string): string;
  renameCategory(id: string, name: string): void;
  setCategoryHidden(id: string, hidden: boolean): void;
  newCode(): void;
  /** Remove the household and all its entries from this device. */
  leaveHousehold(): void;
  showToast(message: string): void;
}

export interface AppContextValue {
  /** Null until loaded, and when this device has no household. */
  state: AppState | null;
  loading: boolean;
  /** Today in IST. A function so tests can fix the date. */
  today: () => ISODate;
  toast: string;
  actions: AppActions;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp must be used inside <AppProvider>');
  return v;
}

/** For screens that only render once a household exists. */
export function useHousehold(): AppContextValue & { state: AppState } {
  const v = useApp();
  if (!v.state) throw new Error('useHousehold needs a household');
  return v as AppContextValue & { state: AppState };
}
