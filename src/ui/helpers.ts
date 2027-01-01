import { walletName as domainWalletName } from '../domain/household';
import { CASH_WALLET, HOUSEHOLD_WALLET, type Household, type PaymentMode } from '../domain/types';

export const MODE_LABEL: Record<PaymentMode, string> = { upi: 'UPI', card: 'Card', bank: 'Bank', cash: 'Cash' };

/** Member colours follow the member, never their rank: 1st blue, 2nd orange, the rest grey. */
export function memberColor(h: Household, memberId: string): string {
  const i = h.members.findIndex((m) => m.id === memberId);
  return i === 0 ? 'var(--m1)' : i === 1 ? 'var(--m2)' : 'var(--m3)';
}

export function memberName(h: Household, memberId: string): string {
  return h.members.find((m) => m.id === memberId)?.name ?? 'Former member';
}

export function categoryName(h: Household, catId: string): string {
  return h.categories.find((c) => c.id === catId)?.name ?? 'Misc';
}

/** "123456" → "123 456". */
export function formatCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

/** "Asha", "Asha and Maa", "Asha, Maa and Dadi". */
export function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Clipboard can be blocked (e.g. insecure context); the code stays visible on screen.
  }
}

/** A wallet's name as shown: "Bank & UPI", "Cash in hand", or a pot's own name. */
export function walletName(h: Household, walletId: string): string {
  const name = domainWalletName(h, walletId);
  return name === 'Unknown wallet' ? 'Former pot' : name;
}

const isPot = (id: string) => id !== HOUSEHOLD_WALLET && id !== CASH_WALLET;

/**
 * What a move is called, in plain words: Got cash (Bank & UPI → Cash in hand),
 * Put cash back, Kept aside for a pot, Took back from a pot.
 */
export function moveTitle(h: Household, from: string, to: string): string {
  if (from === HOUSEHOLD_WALLET && to === CASH_WALLET) return 'Got cash';
  if (from === CASH_WALLET && to === HOUSEHOLD_WALLET) return 'Put cash back';
  if (isPot(to) && !isPot(from)) return `Kept aside for ${walletName(h, to)}`;
  if (isPot(from) && !isPot(to)) return `Took back from ${walletName(h, from)}`;
  return `${walletName(h, from)} → ${walletName(h, to)}`;
}

/** Emoji for the default categories, by name; a custom category shows its first letter. */
const CATEGORY_EMOJI: Record<string, string> = {
  groceries: '🥦',
  rent: '🏠',
  'house help': '🧹',
  utilities: '💡',
  'school fees': '🎒',
  shopping: '🛍️',
  clothes: '👕',
  'eating out': '🍽️',
  transport: '🚕',
  gym: '🏋️',
  misc: '⋯',
  other: '⋯',
};

export function categoryIcon(name: string): string {
  return CATEGORY_EMOJI[name.trim().toLowerCase()] ?? (name.trim().charAt(0).toUpperCase() || '?');
}

/** "Thu 31 Dec" for a chosen date. */
export function shortDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()];
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  return `${day} ${d.getUTCDate()} ${mon}`;
}

/** Share a text with the phone's share sheet; false when the phone has none (use the WhatsApp link). */
export const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';
