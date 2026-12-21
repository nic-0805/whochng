import type { BlackjackRules, SpecialKind } from './rules.js';

/**
 * What the banker taps for each person at the end of a round.
 * The app never sees cards, only the outcome of each hand.
 */
export type Hand =
  | { kind: 'total'; total: number }
  /**
   * An ordinary hand whose exact total doesn't matter: the banker has a special
   * or went bust, so the result is the same whatever the player's total was.
   * Saves the banker tapping a total for every player.
   */
  | { kind: 'normal' }
  | { kind: 'bust' }
  | { kind: 'run' }
  | { kind: SpecialKind };

export type Seat = 'player' | 'banker';

/** Lowest total a real hand can have (2 + 2). */
export const LOWEST_TOTAL = 4;

/**
 * Higher beats lower. Totals share one rank and are then compared by value.
 *   777 > Ban Ban > Ban Luck > Five Card 21 > Five Card > totals > Bust
 */
const RANK: Record<Exclude<Hand['kind'], 'run'>, number> = {
  triple7: 6,
  banBan: 5,
  banLuck: 4,
  fiveCard21: 3,
  fiveCard: 2,
  total: 1,
  normal: 1,
  bust: 0,
};

export function rankOf(hand: Exclude<Hand, { kind: 'run' }>): number {
  return RANK[hand.kind];
}

/** Payout multiplier when this hand wins. */
export function multiplierOf(hand: Hand, rules: BlackjackRules): number {
  switch (hand.kind) {
    case 'total':
    case 'normal':
    case 'bust':
    case 'run':
      return 1;
    default:
      return rules.specials[hand.kind].multiplier;
  }
}

/** Returns a problem description, or null if this hand is allowed under the rules. */
export function validateHand(hand: Hand, rules: BlackjackRules, seat: Seat): string | null {
  switch (hand.kind) {
    case 'total': {
      const lowest = rules.allowStandUnderMin ? LOWEST_TOTAL : rules.minStand;
      if (!Number.isInteger(hand.total) || hand.total < lowest || hand.total > 21) {
        return `Total must be between ${lowest} and 21`;
      }
      return null;
    }
    case 'normal':
      if (seat === 'banker') return 'The banker needs an actual hand';
      return null;
    case 'bust':
      return null;
    case 'run':
      if (seat === 'player' && !rules.playerCanRun) return 'Running is not allowed in this room';
      if (seat === 'banker' && !rules.bankerCanRun) return 'The banker cannot run in this room';
      return null;
    default:
      if (!rules.specials[hand.kind].enabled) return `${HAND_LABELS[hand.kind]} is turned off in this room`;
      return null;
  }
}

export const HAND_LABELS: Record<Hand['kind'], string> = {
  total: 'Total',
  normal: 'Normal',
  bust: 'Bust',
  run: 'Run',
  triple7: '777',
  banBan: 'Ban Ban',
  banLuck: 'Ban Luck',
  fiveCard21: 'Five Card 21',
  fiveCard: 'Five Card',
};

export function describeHand(hand: Hand): string {
  return hand.kind === 'total' ? String(hand.total) : HAND_LABELS[hand.kind];
}

/**
 * True when a player's exact total can't change the result against this banker
 * hand, so a 'normal' hand is enough.
 */
export function totalIrrelevantAgainst(bankerHand: Hand): boolean {
  return bankerHand.kind !== 'total' && bankerHand.kind !== 'normal';
}

/**
 * Big banker hands that beat almost everyone. When the banker has one, the
 * results screen pre-fills every player as beaten and the banker fixes the exceptions.
 */
export function isInstantSpecial(hand: Hand): boolean {
  return hand.kind === 'banBan' || hand.kind === 'banLuck' || hand.kind === 'triple7';
}
