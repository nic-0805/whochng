import type { Cents } from '../money.js';

/** Hands that pay (or cost) more than 1x. */
export type SpecialKind = 'triple7' | 'banBan' | 'banLuck' | 'fiveCard21' | 'fiveCard';

export const SPECIAL_KINDS: readonly SpecialKind[] = [
  'triple7',
  'banBan',
  'banLuck',
  'fiveCard21',
  'fiveCard',
];

export interface SpecialRule {
  enabled: boolean;
  /** Whole-number payout multiplier, e.g. 2 for Ban Luck. */
  multiplier: number;
}

/**
 * House rules for Singapore-style blackjack ("ban luck").
 * Every house plays a little differently, so all of this is configurable per room.
 */
export interface BlackjackRules {
  specials: Record<SpecialKind, SpecialRule>;
  /** A player holding 15 on their first 2 cards may walk away from the round. */
  playerCanRun: boolean;
  /** Extra rule: the banker may also run at 15, which voids the round for everyone. */
  bankerCanRun: boolean;
  /** Lowest total anyone may normally stand on (usually 16). */
  minStand: number;
  /**
   * Extra rule: allow standing below minStand. Low totals are then entered and
   * compared like any other total.
   */
  allowStandUnderMin: boolean;
  minBet: Cents;
  /** null means no maximum. */
  maxBet: Cents | null;
}

export const DEFAULT_RULES: BlackjackRules = {
  specials: {
    triple7: { enabled: true, multiplier: 7 },
    banBan: { enabled: true, multiplier: 3 },
    banLuck: { enabled: true, multiplier: 2 },
    fiveCard21: { enabled: false, multiplier: 3 },
    fiveCard: { enabled: true, multiplier: 2 },
  },
  playerCanRun: true,
  bankerCanRun: false,
  minStand: 16,
  allowStandUnderMin: false,
  minBet: 100,
  maxBet: null,
};

/** Returns a list of problems with a rule set; empty means valid. */
export function validateRules(rules: BlackjackRules): string[] {
  const problems: string[] = [];
  for (const kind of SPECIAL_KINDS) {
    const { multiplier } = rules.specials[kind];
    if (!Number.isInteger(multiplier) || multiplier < 1 || multiplier > 100) {
      problems.push(`${kind} multiplier must be a whole number from 1 to 100`);
    }
  }
  if (!Number.isInteger(rules.minStand) || rules.minStand < 12 || rules.minStand > 21) {
    problems.push('minStand must be a whole number from 12 to 21');
  }
  if (!Number.isSafeInteger(rules.minBet) || rules.minBet < 0) {
    problems.push('minBet must be zero or more');
  }
  if (rules.maxBet !== null && (!Number.isSafeInteger(rules.maxBet) || rules.maxBet < rules.minBet)) {
    problems.push('maxBet must be at least minBet');
  }
  return problems;
}
