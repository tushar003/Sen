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

export function walletName(h: Household, walletId: string): string {
  return h.wallets.find((w) => w.id === walletId)?.name ?? 'Former wallet';
}

/** What a move is called: Household → Cash is an ATM withdrawal, Cash → Household a cash deposit. */
export function moveTitle(h: Household, from: string, to: string): string {
  if (from === HOUSEHOLD_WALLET && to === CASH_WALLET) return 'ATM withdrawal';
  if (from === CASH_WALLET && to === HOUSEHOLD_WALLET) return 'Cash deposit';
  return `${walletName(h, from)} → ${walletName(h, to)}`;
}
