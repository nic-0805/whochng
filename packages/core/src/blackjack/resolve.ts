import type { Cents } from '../money.js';
import { multiplierOf, rankOf, type Hand } from './hands.js';
import type { BlackjackRules } from './rules.js';

/**
 * Settle one player's hand against the banker's.
 *
 * Returns the amount the PLAYER receives from the banker:
 * positive = player wins, negative = player pays the banker, 0 = draw / void.
 *
 * Rules:
 *  1. Banker ran (only possible if the house allows it) → round void, 0.
 *  2. Player ran → 0.
 *  3. Both bust → draw.
 *  4. Higher-ranked hand wins; the winner's hand sets the multiplier.
 *  5. Same rank (both Ban Luck, both 19, ...) → draw.
 */
export function resolveHand(
  playerHand: Hand,
  bankerHand: Hand,
  bet: Cents,
  rules: BlackjackRules,
): Cents {
  if (bankerHand.kind === 'run' || playerHand.kind === 'run') return 0;

  const playerRank = rankOf(playerHand);
  const bankerRank = rankOf(bankerHand);

  let winner: 'player' | 'banker' | 'draw';
  if (playerRank !== bankerRank) {
    winner = playerRank > bankerRank ? 'player' : 'banker';
  } else if (playerHand.kind === 'total' && bankerHand.kind === 'total') {
    winner =
      playerHand.total > bankerHand.total
        ? 'player'
        : playerHand.total < bankerHand.total
          ? 'banker'
          : 'draw';
  } else {
    winner = 'draw';
  }

  if (winner === 'draw') return 0;
  if (winner === 'player') return bet * multiplierOf(playerHand, rules);
  return -bet * multiplierOf(bankerHand, rules);
}
