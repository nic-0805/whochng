import type { Cents } from './money.js';
import { sumBalances, type PlayerId, type Transfer } from './ledger.js';

/**
 * Work out who pays whom at the end of the night, using as few payments as practical.
 *
 * Greedy: the person who owes the most pays the person who is owed the most,
 * as much as one of them needs, then repeat. Each step settles at least one
 * person completely, so n people need at most n − 1 payments.
 *
 * (Finding the true minimum number of payments is NP-hard in general, because it
 * means splitting people into the most groups that each sum to zero. Greedy is
 * simple, deterministic and never worse than n − 1, which is plenty for one table.)
 *
 * Ties are broken by player id so every phone shows the same list.
 */
export function settle(balances: Map<PlayerId, Cents>): Transfer[] {
  if (sumBalances(balances) !== 0) {
    throw new RangeError('Balances do not sum to zero; the ledger is inconsistent');
  }

  const byAmountThenId = (a: [PlayerId, Cents], b: [PlayerId, Cents]) =>
    b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);

  const debtors: [PlayerId, Cents][] = [];
  const creditors: [PlayerId, Cents][] = [];
  for (const [id, balance] of balances) {
    if (balance < 0) debtors.push([id, -balance]);
    else if (balance > 0) creditors.push([id, balance]);
  }

  const transfers: Transfer[] = [];
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(byAmountThenId);
    creditors.sort(byAmountThenId);
    const debtor = debtors[0]!;
    const creditor = creditors[0]!;
    const amount = Math.min(debtor[1], creditor[1]);

    transfers.push({ from: debtor[0], to: creditor[0], amount });
    debtor[1] -= amount;
    creditor[1] -= amount;
    if (debtor[1] === 0) debtors.shift();
    if (creditor[1] === 0) creditors.shift();
  }
  return transfers;
}
