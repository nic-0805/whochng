/**
 * Property-based tests: instead of hand-picked examples, fast-check generates
 * thousands of random sessions and checks that the core promises always hold.
 */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  balancesFromTransfers,
  roundTransfers,
  settle,
  sumBalances,
  type BlackjackRound,
  type BlackjackRules,
  type Hand,
} from '../src/index.js';

const PLAYERS = ['ah-beng', 'jiahui', 'marcus', 'priya', 'siti', 'wei'];

const hand: fc.Arbitrary<Hand> = fc.oneof(
  fc.integer({ min: 4, max: 21 }).map((total): Hand => ({ kind: 'total', total })),
  fc.constantFrom<Hand>(
    { kind: 'bust' },
    { kind: 'normal' },
    { kind: 'run' },
    { kind: 'banBan' },
    { kind: 'banLuck' },
    { kind: 'triple7' },
    { kind: 'fiveCard' },
    { kind: 'fiveCard21' },
  ),
);

const rules: fc.Arbitrary<BlackjackRules> = fc
  .record({
    triple7: fc.integer({ min: 1, max: 10 }),
    banBan: fc.integer({ min: 1, max: 5 }),
    banLuck: fc.integer({ min: 1, max: 5 }),
    fiveCard21: fc.integer({ min: 1, max: 5 }),
    fiveCard: fc.integer({ min: 1, max: 5 }),
  })
  .map((m) => ({
    ...DEFAULT_RULES,
    playerCanRun: true,
    bankerCanRun: true,
    allowStandUnderMin: true,
    specials: {
      triple7: { enabled: true, multiplier: m.triple7 },
      banBan: { enabled: true, multiplier: m.banBan },
      banLuck: { enabled: true, multiplier: m.banLuck },
      fiveCard21: { enabled: true, multiplier: m.fiveCard21 },
      fiveCard: { enabled: true, multiplier: m.fiveCard },
    },
  }));

const round: fc.Arbitrary<BlackjackRound> = fc
  .record({
    bankerId: fc.constantFrom(...PLAYERS),
    bankerHand: hand,
    rules,
    players: fc.subarray(PLAYERS, { minLength: 1 }),
    hands: fc.array(fc.record({ bet: fc.integer({ min: 1, max: 100_000 }), hand }), {
      minLength: PLAYERS.length,
      maxLength: PLAYERS.length,
    }),
  })
  .map(({ bankerId, bankerHand, rules, players, hands }) => ({
    bankerId,
    bankerHand,
    rules,
    entries: players
      .filter((id) => id !== bankerId)
      .map((playerId, i) => ({ playerId, ...hands[i]! })),
  }));

const session = fc.array(round, { maxLength: 60 });

describe('ledger invariants', () => {
  it('balances always sum to exactly zero', () => {
    fc.assert(
      fc.property(session, (rounds) => {
        const balances = balancesFromTransfers(rounds.flatMap(roundTransfers));
        expect(sumBalances(balances)).toBe(0);
      }),
    );
  });

  it('settlement uses at most n − 1 payments and clears every balance', () => {
    fc.assert(
      fc.property(session, (rounds) => {
        const balances = balancesFromTransfers(rounds.flatMap(roundTransfers));
        const payments = settle(balances);

        const nonZero = [...balances.values()].filter((b) => b !== 0).length;
        expect(payments.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));

        const moved = balancesFromTransfers(payments);
        for (const [id, balance] of balances) expect(moved.get(id) ?? 0).toBe(balance);
        for (const p of payments) expect(Number.isSafeInteger(p.amount) && p.amount > 0).toBe(true);
      }),
    );
  });

  it('swapping who has which hand flips the result', () => {
    fc.assert(
      fc.property(hand, hand, rules, fc.integer({ min: 1, max: 10_000 }), (a, b, r, bet) => {
        // Running is a one-sided choice; skip it for this symmetry check.
        fc.pre(a.kind !== 'run' && b.kind !== 'run');
        const forward = roundTransfers({
          bankerId: 'x',
          bankerHand: b,
          rules: r,
          entries: [{ playerId: 'y', bet, hand: a }],
        });
        const reverse = roundTransfers({
          bankerId: 'y',
          bankerHand: a,
          rules: r,
          entries: [{ playerId: 'x', bet, hand: b }],
        });
        expect(balancesFromTransfers(forward)).toEqual(balancesFromTransfers(reverse));
      }),
    );
  });
});
