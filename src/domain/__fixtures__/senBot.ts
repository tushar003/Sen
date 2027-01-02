/**
 * Synthetic data for the Sen bot tests: the made-up Sharma family and a
 * made-up "Atlas Visa Services" payment screenshot. No real person, bank,
 * account or reference number appears here.
 */
import type { ReceiptReading } from '../receiptRead';
import type { AppState, Entry, Household } from '../types';

export const SEN_TODAY = '2027-01-02';

/** The founder's typed list, as sent (the spends only; nothing personal). */
export const FOUNDER_LIST = 'Tickets - 80\nCoffee - 488\nMandir - 10\nChap - 190\nDal - 136';

export const sharma: Household = {
  name: 'Sharma Family',
  code: '314159',
  members: [
    { id: 'sunita', name: 'Sunita', joined: true },
    { id: 'rahul', name: 'Rahul', joined: true },
  ],
  categories: [
    { id: 'groceries', name: 'Groceries', hidden: false },
    { id: 'rent', name: 'Rent', hidden: false },
    { id: 'househelp', name: 'House help', hidden: false },
    { id: 'utilities', name: 'Utilities', hidden: false },
    { id: 'school', name: 'School fees', hidden: false },
    { id: 'shopping', name: 'Shopping', hidden: false },
    { id: 'clothes', name: 'Clothes', hidden: false },
    { id: 'eatingout', name: 'Eating out', hidden: false },
    { id: 'transport', name: 'Transport', hidden: false },
    { id: 'gym', name: 'Gym', hidden: false },
    { id: 'misc', name: 'Misc', hidden: false },
  ],
  wallets: [
    { id: 'household', name: 'Household', kind: 'household', closed: false },
    { id: 'cash', name: 'Cash', kind: 'cash', closed: false },
  ],
};

export const sharmaState = (entries: Entry[] = [], over: Partial<AppState> = {}): AppState => ({
  v: 1,
  household: sharma,
  me: 'sunita',
  lastMode: 'upi',
  entries,
  ...over,
});

/** What the model would return for the made-up Atlas Visa Services receipt. */
export const atlasReading: ReceiptReading = {
  status: 'success',
  direction: 'paid',
  paymentCount: 1,
  amountDigits: '₹15,600',
  amountWords: 'Fifteen Thousand Six Hundred Rupees Only',
  amountCount: 1,
  payee: 'Atlas Visa Services Privat…',
  upiId: 'atlasvisa@exampleupi',
  dateText: '24 Dec, 11:40 AM',
  method: 'upi',
};
