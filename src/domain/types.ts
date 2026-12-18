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

export interface Household {
  name: string;
  /** 6-digit join code. */
  code: string;
  members: Member[];
  categories: Category[];
}

interface EntryBase {
  id: string;
  date: ISODate;
  amount: Paise;
  /** Member who paid (expense), withdrew (atm) or sent the money (transfer). */
  by: string;
  note?: string;
  /** Milliseconds since epoch; orders entries on the same date. */
  createdAt: number;
}

export interface Expense extends EntryBase {
  kind: 'expense';
  cat: string;
  mode: PaymentMode;
}

/** ATM withdrawal: moves money into the member's Cash wallet. Not spending. */
export interface AtmWithdrawal extends EntryBase {
  kind: 'atm';
}

/** Credit card bill payment. Not spending (the card expenses already counted). */
export interface CardBillPayment extends EntryBase {
  kind: 'transfer';
  tkind: 'card';
}

/** Money handed from one member to another. Not spending. */
export interface MemberTransfer extends EntryBase {
  kind: 'transfer';
  tkind: 'member';
  to: string;
  mode: PaymentMode;
}

export type Transfer = CardBillPayment | MemberTransfer;

export type Entry = Expense | AtmWithdrawal | Transfer;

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
