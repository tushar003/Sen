import type { CreateHouseholdInput } from '../domain/household';
import type { ReadResult } from '../domain/receiptRead';
import type { AppState, Entry, Household, Member, PaymentMode } from '../domain/types';

/** What a join code shows before joining: the household and who is in it. */
export interface JoinInfo {
  householdName: string;
  members: Member[];
}

/** Join as someone already in the household, or as a new member. */
export type JoinAs = { memberId: string } | { name: string };

/**
 * Where the app keeps its data. The live app uses `apiStore` (Sen's server and
 * database); tests use `memoryStore`. One method per action, so a phone only
 * sends what changed and other phones' changes are never overwritten.
 *
 * Failures: a `HouseholdError` carries a message to show the user (bad input,
 * wrong code); `SignedOutError` means this phone no longer has access;
 * `ConnectionError` means the server couldn't be reached.
 */
export interface Store {
  /** The household as it is now, or null if this phone hasn't joined one. */
  load(): Promise<AppState | null>;
  createHousehold(input: CreateHouseholdInput): Promise<AppState>;
  lookupCode(code: string): Promise<JoinInfo>;
  join(code: string, as: JoinAs): Promise<AppState>;
  saveEntry(entry: Entry): Promise<void>;
  /** Save several new entries together (Sen's Save): all of them, or none if any is invalid. */
  saveEntries(entries: Entry[]): Promise<void>;
  /** Whether this server can read payment screenshots (an OpenAI key is set and not switched off). */
  botStatus(): Promise<{ screenshots: boolean }>;
  /** Read a payment screenshot (a JPEG data URL). Always resolves with a kind, unless the server can't be reached. */
  readScreenshot(dataUrl: string): Promise<ReadResult>;
  deleteEntry(id: string): Promise<void>;
  addCategory(name: string): Promise<Household>;
  renameCategory(id: string, name: string): Promise<Household>;
  setCategoryHidden(id: string, hidden: boolean): Promise<Household>;
  newCode(): Promise<Household>;
  addWallet(name: string): Promise<Household>;
  renameWallet(id: string, name: string): Promise<Household>;
  /**
   * Close a reserved wallet. Money left in it moves to the wallet `to` (or a
   * shortfall is covered from it) first, so both the household and the entries change.
   */
  closeWallet(id: string, to: string | null): Promise<{ household: Household; entries: Entry[] }>;
  /** Remembered on this phone only: the default mode for the next expense. */
  setLastMode(mode: PaymentMode): Promise<void>;
  /** Sign this phone out. The household stays for the other members. */
  leave(): Promise<void>;
}

export class SignedOutError extends Error {
  constructor() {
    super('This phone is signed out of the household.');
    this.name = 'SignedOutError';
  }
}

export class ConnectionError extends Error {
  constructor(message = 'Couldn’t reach Sen. Check your connection.') {
    super(message);
    this.name = 'ConnectionError';
  }
}
