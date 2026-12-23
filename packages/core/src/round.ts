/**
 * One round: how each player did against the banker.
 *
 * The app doesn't ask what anyone was holding. The banker can open players one at a time
 * and draw in between, so there may be no single banker hand to compare against, and
 * everyone at the table can see who won anyway.
 */
import type { PlayerId, Transfer } from './ledger.js';
import type { Cents } from './money.js';

/** From the player's side: 'won' means the banker pays. 'draw' also covers running at 15. */
export type Outcome = 'won' | 'lost' | 'draw';

export interface RoundEntry {
  playerId: PlayerId;
  /** The bet when the result came in. Changing it later is for the next round. */
  bet: Cents;
  outcome: Outcome;
  /** 1, or more for a special hand on either side. Always 1 for a draw. */
  times: number;
}

export interface Round {
  bankerId: PlayerId;
  entries: RoundEntry[];
}

/** What the player gains (positive) or loses (negative). */
export function entryAmount({ bet, outcome, times }: Omit<RoundEntry, 'playerId'>): Cents {
  if (outcome === 'draw') return 0;
  return outcome === 'won' ? bet * times : -bet * times;
}

/** The banker's side: exactly the opposite of everyone else's put together. */
export function bankerAmount(round: Round): Cents {
  // Subtracting from 0 rather than negating, so an even round is 0 and never -0.
  return round.entries.reduce((sum, entry) => sum - entryAmount(entry), 0);
}

/**
 * Turn a round into transfers between the banker and each player.
 * Every result is money moving between exactly two people, so the
 * ledger always sums to zero.
 */
export function roundTransfers(round: Round): Transfer[] {
  const transfers: Transfer[] = [];
  for (const entry of round.entries) {
    const amount = entryAmount(entry);
    if (amount > 0) transfers.push({ from: round.bankerId, to: entry.playerId, amount });
    else if (amount < 0) transfers.push({ from: entry.playerId, to: round.bankerId, amount: -amount });
  }
  return transfers;
}
