import type { Cents } from '../money.js';
import type { PlayerId, Transfer } from '../ledger.js';
import { totalIrrelevantAgainst, validateHand, type Hand } from './hands.js';
import { resolveHand } from './resolve.js';
import type { BlackjackRules } from './rules.js';

export interface RoundEntry {
  playerId: PlayerId;
  bet: Cents;
  hand: Hand;
}

/** One completed blackjack round, as entered by the banker. */
export interface BlackjackRound {
  bankerId: PlayerId;
  bankerHand: Hand;
  entries: RoundEntry[];
  /**
   * The rules this round was played under. Stored with the round so changing
   * the house rules mid-session never rewrites the past.
   */
  rules: BlackjackRules;
}

/** Returns a list of problems with a round; empty means it can be saved. */
export function validateRound(round: BlackjackRound): string[] {
  const problems: string[] = [];
  const { rules } = round;

  const bankerProblem = validateHand(round.bankerHand, rules, 'banker');
  if (bankerProblem) problems.push(`Banker: ${bankerProblem}`);

  const seen = new Set<PlayerId>();
  for (const entry of round.entries) {
    if (entry.playerId === round.bankerId) problems.push('The banker cannot also be a player');
    if (seen.has(entry.playerId)) problems.push(`${entry.playerId} appears twice`);
    seen.add(entry.playerId);

    if (!Number.isSafeInteger(entry.bet) || entry.bet <= 0) {
      problems.push(`${entry.playerId}: bet must be a positive amount`);
    } else {
      if (entry.bet < rules.minBet) problems.push(`${entry.playerId}: bet is below the minimum`);
      if (rules.maxBet !== null && entry.bet > rules.maxBet) {
        problems.push(`${entry.playerId}: bet is above the maximum`);
      }
    }

    const handProblem = validateHand(entry.hand, rules, 'player');
    if (handProblem) problems.push(`${entry.playerId}: ${handProblem}`);
    if (entry.hand.kind === 'normal' && !totalIrrelevantAgainst(round.bankerHand)) {
      problems.push(`${entry.playerId}: needs a total, because the banker has a total`);
    }
  }
  return problems;
}

/** Each player's result for the round (positive = player won from the banker). */
export function roundResults(round: BlackjackRound): Map<PlayerId, Cents> {
  const results = new Map<PlayerId, Cents>();
  for (const entry of round.entries) {
    results.set(entry.playerId, resolveHand(entry.hand, round.bankerHand, entry.bet, round.rules));
  }
  return results;
}

/**
 * Turn a round into transfers between the banker and each player.
 * Every result is money moving between exactly two people, so the
 * ledger always sums to zero.
 */
export function roundTransfers(round: BlackjackRound): Transfer[] {
  const transfers: Transfer[] = [];
  for (const [playerId, amount] of roundResults(round)) {
    if (amount > 0) transfers.push({ from: round.bankerId, to: playerId, amount });
    else if (amount < 0) transfers.push({ from: playerId, to: round.bankerId, amount: -amount });
  }
  return transfers;
}
