import type { Cents } from './money.js';

/** Hands that pay (or cost) more than 1x. */
export type SpecialKind = 'triple7' | 'banBan' | 'banLuck' | 'fiveCard21' | 'fiveCard';

export const SPECIAL_KINDS: readonly SpecialKind[] = ['banLuck', 'banBan', 'triple7', 'fiveCard', 'fiveCard21'];

export interface SpecialRule {
  enabled: boolean;
  /** Whole-number payout multiplier, e.g. 2 for Ban Luck. */
  multiplier: number;
}

/**
 * What a table agrees on before playing. Every house plays a little differently.
 *
 * Only things that change who pays how much belong here. How the cards are played
 * (running at 15, when to stand) is up to the table: the app never needs to know.
 */
export interface HouseRules {
  specials: Record<SpecialKind, SpecialRule>;
  minBet: Cents;
  /** null means no maximum. */
  maxBet: Cents | null;
}

export const DEFAULT_RULES: HouseRules = {
  specials: {
    triple7: { enabled: true, multiplier: 7 },
    banBan: { enabled: true, multiplier: 3 },
    banLuck: { enabled: true, multiplier: 2 },
    fiveCard21: { enabled: false, multiplier: 3 },
    fiveCard: { enabled: true, multiplier: 2 },
  },
  minBet: 100,
  maxBet: null,
};

/** A payout above 1x, and the special hands that earn it. */
export interface Payout {
  times: number;
  hands: SpecialKind[];
}

/** The payouts to offer, smallest first: 2x (Ban Luck, Five Card), 3x (Ban Ban), 7x (777). */
export function payouts(rules: HouseRules): Payout[] {
  const byTimes = new Map<number, SpecialKind[]>();
  for (const kind of SPECIAL_KINDS) {
    const { enabled, multiplier } = rules.specials[kind];
    if (enabled && multiplier > 1) byTimes.set(multiplier, [...(byTimes.get(multiplier) ?? []), kind]);
  }
  return [...byTimes].map(([times, hands]) => ({ times, hands })).sort((a, b) => a.times - b.times);
}

/** Returns a list of problems with a rule set; empty means valid. */
export function validateRules(rules: HouseRules): string[] {
  const problems: string[] = [];
  for (const kind of SPECIAL_KINDS) {
    const { multiplier } = rules.specials[kind];
    if (!Number.isInteger(multiplier) || multiplier < 1 || multiplier > 100) {
      problems.push('Payouts must be whole numbers from 1x to 100x');
      break;
    }
  }
  if (!Number.isSafeInteger(rules.minBet) || rules.minBet < 0) {
    problems.push('Minimum bet must be zero or more');
  }
  if (rules.maxBet !== null && (!Number.isSafeInteger(rules.maxBet) || rules.maxBet < rules.minBet)) {
    problems.push('Maximum bet must be at least the minimum');
  }
  return problems;
}
