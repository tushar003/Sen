/** Money is always an integer number of paise (₹12.50 → 1250). */
export type Paise = number;

/** A calendar date in IST, written `YYYY-MM-DD`. */
export type ISODate = string;

/** A calendar month in IST, written `YYYY-MM`. */
export type MonthKey = string;

export type PaymentMode = 'upi' | 'card' | 'bank' | 'cash';

export const PAYMENT_MODES: readonly PaymentMode[] = ['upi', 'card', 'bank', 'cash'];

export interface Member {
  id: string;
  name: string;
  /** False for members the creator added who have not joined on their own device yet. */
  joined: boolean;
}

export interface Category {
  id: string;
  name: string;
  /** Categories are never deleted, only hidden. */
  hidden: boolean;
}

/** Household and Cash always exist; reserved wallets (Travel, Savings…) are made by the family. */
export type WalletKind = 'household' | 'cash' | 'reserved';

/** Fixed ids of the two wallets every household has. */
export const HOUSEHOLD_WALLET = 'household';
export const CASH_WALLET = 'cash';

export interface Wallet {
  id: string;
  name: string;
  kind: WalletKind;
  /** Closed wallets keep their past entries but can't be picked for new ones. Only reserved wallets close. */
  closed: boolean;
}

export interface Household {
  name: string;
  /** 6-digit join code. */
  code: string;
  members: Member[];
  categories: Category[];
  /** Household first, then Cash, then reserved wallets in the order they were made. */
  wallets: Wallet[];
}

interface EntryBase {
  id: string;
  date: ISODate;
  amount: Paise;
  /** Member who paid (expense), contributed (contribution) or moved the money (move). */
  by: string;
  note?: string;
  /** Milliseconds since epoch; orders entries on the same date. */
  createdAt: number;
}

/** Spending. Cash mode is always paid from the Cash wallet, and the Cash wallet only pays in cash. */
export interface Expense extends EntryBase {
  kind: 'expense';
  cat: string;
  mode: PaymentMode;
  /** Wallet id the money came out of. */
  from: string;
}

/**
 * Money in: a member putting money into the Household wallet, or straight into
 * Cash (`to: 'cash'`, e.g. cash handed over from the shop). Money only enters Sen this way.
 */
export interface Contribution extends EntryBase {
  kind: 'contribution';
  /** Absent means Household. */
  to?: typeof CASH_WALLET;
}

/**
 * Money moving between two wallets. Not spending. Household → Cash is an ATM
 * withdrawal and Cash → Household is a cash deposit.
 */
export interface Move extends EntryBase {
  kind: 'move';
  from: string;
  to: string;
}

export type Entry = Expense | Contribution | Move;

/** Everything one device keeps. Versioned so storage can migrate it later. */
export interface AppState {
  v: 1;
  household: Household;
  /** Id of the member using this device. */
  me: string;
  /** Payment mode of the last saved expense; the default for the next one. */
  lastMode: PaymentMode;
  entries: Entry[];
}
