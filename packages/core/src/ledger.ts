import type { Cents } from './money.js';

export type PlayerId = string;

/** Money moving from one person to another. `amount` is always positive. */
export interface Transfer {
  from: PlayerId;
  to: PlayerId;
  amount: Cents;
}

/**
 * Net balance per person from a list of transfers.
 * Every transfer adds to one balance and subtracts the same amount from another,
 * so the balances always sum to exactly zero.
 */
export function balancesFromTransfers(
  transfers: Iterable<Transfer>,
  players: Iterable<PlayerId> = [],
): Map<PlayerId, Cents> {
  const balances = new Map<PlayerId, Cents>();
  for (const id of players) balances.set(id, 0);
  for (const { from, to, amount } of transfers) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw new RangeError(`Transfer amount must be a positive integer number of cents, got ${amount}`);
    }
    if (from === to) throw new RangeError(`Transfer from ${from} to themselves`);
    balances.set(from, (balances.get(from) ?? 0) - amount);
    balances.set(to, (balances.get(to) ?? 0) + amount);
  }
  return balances;
}

export function sumBalances(balances: Map<PlayerId, Cents>): Cents {
  let sum = 0;
  for (const value of balances.values()) sum += value;
  return sum;
}
