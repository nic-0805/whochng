import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  balancesFromTransfers,
  roundTransfers,
  validateRound,
  type BlackjackRound,
  type BlackjackRules,
} from '../src/index.js';

const round = (overrides: Partial<BlackjackRound> = {}): BlackjackRound => ({
  bankerId: 'wei',
  bankerHand: { kind: 'total', total: 18 },
  entries: [
    { playerId: 'jiahui', bet: 500, hand: { kind: 'banLuck' } },
    { playerId: 'marcus', bet: 200, hand: { kind: 'bust' } },
    { playerId: 'priya', bet: 300, hand: { kind: 'total', total: 18 } },
  ],
  rules: DEFAULT_RULES,
  ...overrides,
});

describe('roundTransfers', () => {
  it('turns each result into a transfer between player and banker', () => {
    expect(roundTransfers(round())).toEqual([
      { from: 'wei', to: 'jiahui', amount: 1000 },
      { from: 'marcus', to: 'wei', amount: 200 },
    ]);
  });

  it('banker net is the opposite of everyone else', () => {
    const balances = balancesFromTransfers(roundTransfers(round()));
    expect(balances.get('wei')).toBe(-800);
    expect(balances.get('jiahui')).toBe(1000);
    expect(balances.get('marcus')).toBe(-200);
  });

  it('banker 777 collects 7x from every player', () => {
    const transfers = roundTransfers(
      round({
        bankerHand: { kind: 'triple7' },
        entries: [
          { playerId: 'jiahui', bet: 100, hand: { kind: 'total', total: 21 } },
          { playerId: 'marcus', bet: 200, hand: { kind: 'banBan' } },
        ],
      }),
    );
    expect(transfers).toEqual([
      { from: 'jiahui', to: 'wei', amount: 700 },
      { from: 'marcus', to: 'wei', amount: 1400 },
    ]);
  });
});

describe('validateRound', () => {
  it('accepts a normal round', () => {
    expect(validateRound(round())).toEqual([]);
  });

  it('rejects hands the house has turned off', () => {
    const noRunning: BlackjackRules = { ...DEFAULT_RULES, playerCanRun: false };
    const problems = validateRound(
      round({ rules: noRunning, entries: [{ playerId: 'marcus', bet: 200, hand: { kind: 'run' } }] }),
    );
    expect(problems).toEqual(['marcus: Running is not allowed in this room']);
  });

  it('only lets the banker run when the extra rule is on', () => {
    expect(validateRound(round({ bankerHand: { kind: 'run' } }))).toEqual([
      'Banker: The banker cannot run in this room',
    ]);
    const bankerRuns: BlackjackRules = { ...DEFAULT_RULES, bankerCanRun: true };
    expect(validateRound(round({ bankerHand: { kind: 'run' }, rules: bankerRuns }))).toEqual([]);
  });

  it('accepts a normal hand only when the banker has a special or bust', () => {
    const entries = [{ playerId: 'marcus', bet: 200, hand: { kind: 'normal' } as const }];
    expect(validateRound(round({ bankerHand: { kind: 'banLuck' }, entries }))).toEqual([]);
    expect(validateRound(round({ bankerHand: { kind: 'bust' }, entries }))).toEqual([]);
    expect(validateRound(round({ entries }))).toEqual([
      'marcus: needs a total, because the banker has a total',
    ]);
    expect(validateRound(round({ bankerHand: { kind: 'normal' } }))).toEqual([
      'Banker: The banker needs an actual hand',
    ]);
  });

  it('rejects Five Card 21 unless enabled', () => {
    const problems = validateRound(
      round({ entries: [{ playerId: 'marcus', bet: 200, hand: { kind: 'fiveCard21' } }] }),
    );
    expect(problems).toEqual(['marcus: Five Card 21 is turned off in this room']);
  });

  it('rejects totals below the minimum to stand', () => {
    const problems = validateRound(
      round({ entries: [{ playerId: 'marcus', bet: 200, hand: { kind: 'total', total: 15 } }] }),
    );
    expect(problems).toEqual(['marcus: Total must be between 16 and 21']);
  });

  it('allows standing under the minimum when the extra rule is on', () => {
    const lowStand: BlackjackRules = { ...DEFAULT_RULES, allowStandUnderMin: true };
    const entries = [{ playerId: 'marcus', bet: 200, hand: { kind: 'total', total: 14 } as const }];
    expect(validateRound(round({ rules: lowStand, entries }))).toEqual([]);
    expect(validateRound(round({ rules: lowStand, entries: [{ ...entries[0]!, hand: { kind: 'total', total: 3 } }] }))).toEqual([
      'marcus: Total must be between 4 and 21',
    ]);
  });

  it('rejects bad bets, duplicate players and the banker playing themselves', () => {
    const problems = validateRound(
      round({
        rules: { ...DEFAULT_RULES, minBet: 100, maxBet: 1000 },
        entries: [
          { playerId: 'wei', bet: 200, hand: { kind: 'bust' } },
          { playerId: 'marcus', bet: 50, hand: { kind: 'bust' } },
          { playerId: 'marcus', bet: 5000, hand: { kind: 'bust' } },
          { playerId: 'priya', bet: 2.5, hand: { kind: 'bust' } },
        ],
      }),
    );
    expect(problems).toEqual([
      'The banker cannot also be a player',
      'marcus: bet is below the minimum',
      'marcus appears twice',
      'marcus: bet is above the maximum',
      'priya: bet must be a positive amount',
    ]);
  });
});
