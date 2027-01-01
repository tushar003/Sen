import { addMonths, monthLabel } from './dates';
import { isEveryday, monthSummary, OTHER, topWithOther, totalsByCategory, totalsByPerson } from './ledger';
import { compareToPreviousMonth } from './insights';
import { formatINR } from './money';
import type { Entry, Household, MonthKey } from './types';

const monthName = (month: MonthKey) => monthLabel(month).split(' ')[0];

/** "₹2,100.00 less than November", "₹2,100.00 more than November", "same as November"; null with nothing to compare. */
export function comparisonText(diff: number | null, month: MonthKey): string | null {
  if (diff === null) return null;
  const prev = monthName(addMonths(month, -1));
  if (diff === 0) return `Same as ${prev}`;
  return `${formatINR(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than ${prev}`;
}

/**
 * The month as a short text to send on WhatsApp. Lines with nothing in them
 * are left out; "Totals only" keeps just the heading, the spending, what is
 * left and the sign-off. With `current` (the month in progress) there is no
 * comparison with the month before, and the spending reads "Spent so far". Amounts come from the same ledger functions as the screens.
 */
export function monthShareText(
  entries: readonly Entry[],
  h: Household,
  month: MonthKey,
  { totalsOnly = false, current = false }: { totalsOnly?: boolean; current?: boolean } = {},
): string {
  const s = monthSummary(entries, h.wallets, month);
  const name = (list: readonly { id: string; name: string }[], id: string) => list.find((x) => x.id === id)?.name ?? '?';
  // A month that isn't over can't be fairly compared with a whole month: say "so far" instead.
  const compare = current ? null : comparisonText(compareToPreviousMonth(entries, h.wallets, month), month);
  const keptAside = s.wallets.filter((w) => !isEveryday(w.id)).reduce((t, w) => t + w.closing, 0);

  const lines: (string | null)[] = [`${h.name} · ${monthLabel(month)}`];
  lines.push(`Spent ${current ? 'so far ' : ''}${formatINR(s.spent)}${compare ? ` (${compare.charAt(0).toLowerCase()}${compare.slice(1)})` : ''}`);
  if (!totalsOnly) {
    const cats = topWithOther(totalsByCategory(entries, month, 'everyday'), 3);
    lines.push(cats.length ? cats.map((c) => `${c.id === OTHER ? 'Other' : name(h.categories, c.id)} ${formatINR(c.total)}`).join(' · ') : null);
    const paid = totalsByPerson(entries, month, 'everyday');
    lines.push(paid.length ? `Paid: ${paid.map((p) => `${name(h.members, p.id)} ${formatINR(p.total)}`).join(' · ')}` : null);
    lines.push(s.contributions.length ? `Money in: ${s.contributions.map((c) => `${name(h.members, c.id)} ${formatINR(c.total)}`).join(' · ')}` : null);
  }
  // A household that only records spending has nothing to measure "left" against.
  if (s.available > 0) lines.push(`Left: ${formatINR(s.remaining)}${keptAside !== 0 ? ` · Kept aside: ${formatINR(keptAside)}` : ''}`);
  lines.push('Sent from Sen');
  return lines.filter((l): l is string => l !== null).join('\n');
}

/** The WhatsApp link for a text, used where the phone has no share sheet. */
export const whatsappLink = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`;
