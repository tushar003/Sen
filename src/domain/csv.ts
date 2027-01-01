import { walletName } from './household';
import { recentEntries } from './ledger';
import type { Entry, Household, Paise } from './types';

export const CSV_HEADER = 'Date,Type,Amount,Category,Paid with,Who,Wallet,Note';

/** The byte-order mark Excel needs to read the file as UTF-8 (₹, names). Added when downloading. */
export const CSV_BOM = '\uFEFF';

const MODE: Record<string, string> = { upi: 'UPI', card: 'Card', bank: 'Bank', cash: 'Cash' };

/** Paise as plain rupees with 2 decimals and no grouping: 5 → "0.05", 284050 → "2840.50". */
export function paiseToPlain(p: Paise): string {
  const abs = Math.abs(p);
  return `${p < 0 ? '-' : ''}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** A CSV cell: quoted when it holds a comma, a quote or a line break; quotes doubled. */
function cell(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Every entry as CSV rows, oldest first, with a header row. Lines end with CRLF, as Excel expects. */
export function entriesToCsv(entries: readonly Entry[], h: Household): string {
  const name = (list: readonly { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? '';
  const rows = [...recentEntries(entries, Infinity)].reverse().map((e) => {
    const common = { date: e.date, amount: paiseToPlain(e.amount), who: name(h.members, e.by), note: e.note ?? '' };
    let type: string;
    let cat = '';
    let mode = '';
    let wallet: string;
    if (e.kind === 'expense') {
      type = 'Spent';
      cat = name(h.categories, e.cat);
      mode = MODE[e.mode];
      wallet = walletName(h, e.from);
    } else if (e.kind === 'contribution') {
      type = 'Money in';
      wallet = walletName(h, e.to ?? 'household');
    } else {
      type = 'Move';
      wallet = `${walletName(h, e.from)} → ${walletName(h, e.to)}`;
    }
    return [common.date, type, common.amount, cat, mode, common.who, wallet, common.note].map(cell).join(',');
  });
  return [CSV_HEADER, ...rows].join('\r\n') + '\r\n';
}

/** "Sharma Family", 2027-01-01 → "sen-sharma-family-2027-01-01.csv". */
export function csvFileName(householdName: string, today: string): string {
  const slug = householdName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'family';
  return `sen-${slug}-${today}.csv`;
}
