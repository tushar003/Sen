import { createContext, useContext } from 'react';
import { HouseholdError, type CreateHouseholdInput } from '../domain/household';
import type { ReadResult } from '../domain/receiptRead';
import type { AppState, Entry, ISODate } from '../domain/types';
import type { JoinAs, JoinInfo } from '../storage/store';

/**
 * Every action waits for the server, then updates the screen. On failure it
 * rejects: with a HouseholdError whose message the screen shows next to the
 * form, or with an ActionFailed after a toast has already told the user.
 */
export interface AppActions {
  createHousehold(input: CreateHouseholdInput): Promise<void>;
  lookupCode(code: string): Promise<JoinInfo>;
  join(code: string, as: JoinAs): Promise<void>;
  saveEntry(entry: Entry): Promise<void>;
  /**
   * Save several new entries together (Sen's card): all or none. Unlike the
   * other actions it shows no toast on failure; the card says what happened.
   */
  saveEntries(entries: Entry[]): Promise<void>;
  /** Whether screenshots can be read; false if the server can't be reached. */
  botStatus(): Promise<{ screenshots: boolean }>;
  /** Read a payment screenshot. Rejects (ConnectionError) only when the server can't be reached. */
  readScreenshot(dataUrl: string): Promise<ReadResult>;
  deleteEntry(id: string): Promise<void>;
  /** Delete an entry now and offer Undo in the toast, which saves it back as it was. */
  removeEntry(entry: Entry): Promise<void>;
  /** Resolves to the new (or re-shown) category's id. */
  addCategory(name: string): Promise<string>;
  renameCategory(id: string, name: string): Promise<void>;
  setCategoryHidden(id: string, hidden: boolean): Promise<void>;
  newCode(): Promise<void>;
  /** Resolves to the new wallet's id. */
  addWallet(name: string): Promise<string>;
  renameWallet(id: string, name: string): Promise<void>;
  /** Close a reserved wallet; money left in it moves to `to` first (or a shortfall is covered from it). */
  closeWallet(id: string, to: string | null): Promise<void>;
  /** Sign this phone out. The household stays for the other members. */
  leaveHousehold(): Promise<void>;
  /** Fetch the latest from the server, e.g. other members' new entries. */
  refresh(): Promise<void>;
  showToast(message: string, action?: ToastAction): void;
  /** Show the big green tick for a moment, and tell screen readers `message` (e.g. "Saved"). */
  showSaved(message: string): void;
}

/** The "saved" tick on screen. `id` changes each time, so a second save replays the animation. */
export interface SavedTick {
  id: number;
  message: string;
}

/** A button in the toast, e.g. Undo. */
export interface ToastAction {
  label: string;
  run: () => void;
}

export interface Toast {
  message: string;
  action?: ToastAction;
}

/** An action failed and the user has already been told (by a toast). */
export class ActionFailed extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActionFailed';
  }
}

export interface AppContextValue {
  /** Null until loaded, and when this device has no household. */
  state: AppState | null;
  loading: boolean;
  /** Set when the first load failed, e.g. offline. */
  loadError: string;
  /** Today in IST. A function so tests can fix the date. */
  today: () => ISODate;
  toast: Toast | null;
  saved: SavedTick | null;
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

/**
 * For a failed action in a screen: the message to show next to the form, or
 * null when a toast has already told the user. Rethrows anything unexpected.
 */
export function formMessage(e: unknown): string | null {
  if (e instanceof HouseholdError) return e.message;
  if (e instanceof ActionFailed) return null;
  throw e;
}
