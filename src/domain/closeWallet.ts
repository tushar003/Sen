import { draftToEntry, newDraft } from './entryDraft';
import { closeWallet, HouseholdError, walletName } from './household';
import { walletBalance } from './ledger';
import { formatINR, paiseToInput } from './money';
import type { AppState, Entry, Household, ISODate } from './types';

/**
 * Close a reserved wallet, first emptying it into the wallet `to`: money left
 * in it moves to `to`, and a negative balance is covered from `to`. That move
 * is an ordinary entry dated today, so it shows in history and the statement.
 */
export function closeWalletWithBalance(
  state: AppState,
  walletId: string,
  to: string | null,
  today: ISODate,
  meta: { id: string; createdAt: number },
): { household: Household; entry: Entry | null } {
  const h = state.household;
  const balance = walletBalance(state.entries, walletId);
  if (balance === 0) return { household: closeWallet(h, walletId, 0), entry: null };

  const name = walletName(h, walletId);
  if (!to) {
    throw new HouseholdError(
      balance > 0
        ? `Pick where the ${formatINR(balance)} left in ${name} should go.`
        : `${name} is ${formatINR(-balance)} short. Pick where to cover it from.`,
    );
  }
  const draft = {
    ...newDraft(state, today, 'move', balance > 0 ? { from: walletId, to } : { from: to, to: walletId }),
    amount: paiseToInput(Math.abs(balance)),
    note: `Closing ${name}`,
  };
  const result = draftToEntry(draft, state, today, meta);
  if (!result.ok) throw new HouseholdError(result.error);
  const after = [...state.entries, result.entry];
  return { household: closeWallet(h, walletId, walletBalance(after, walletId)), entry: result.entry };
}
