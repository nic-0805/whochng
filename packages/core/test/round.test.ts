import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  balancesFromTransfers,
  bankerAmount,
  entryAmount,
  payouts,
  roundTransfers,
  validateRules,
  type Round,
} from '../src/index.js';

describe('one result', () => {
  it('wins and loses the bet, times any special hand', () => {
    expect(entryAmount({ bet: 500, outcome: 'won', times: 1 })).toBe(500);
    expect(entryAmount({ bet: 500, outcome: 'lost', times: 1 })).toBe(-500);
    expect(entryAmount({ bet: 500, outcome: 'won', times: 7 })).toBe(3500);
    expect(entryAmount({ bet: 500, outcome: 'lost', times: 2 })).toBe(-1000);
    expect(entryAmount({ bet: 500, outcome: 'draw', times: 1 })).toBe(0);
  });
});

describe('a round', () => {
  const round: Round = {
    bankerId: 'me',
    entries: [
      { playerId: 'alice', bet: 500, outcome: 'won', times: 1 },
      { playerId: 'bob', bet: 200, outcome: 'won', times: 2 },
      { playerId: 'charlie', bet: 300, outcome: 'lost', times: 1 },
      { playerId: 'dan', bet: 900, outcome: 'draw', times: 1 },
    ],
  };

  it("the banker's result is the opposite of everyone else's", () => {
    expect(bankerAmount(round)).toBe(-600);
    expect(Object.fromEntries(balancesFromTransfers(roundTransfers(round)))).toEqual({
      me: -600,
      alice: 500,
      bob: 400,
      charlie: -300,
    });
  });

  it('an even round is exactly 0', () => {
    expect(Object.is(bankerAmount({ bankerId: 'me', entries: [round.entries[3]!] }), 0)).toBe(true);
  });
});

describe('payouts', () => {
  it('groups special hands by what they pay', () => {
    expect(payouts(DEFAULT_RULES)).toEqual([
      { times: 2, hands: ['banLuck', 'fiveCard'] },
      { times: 3, hands: ['banBan'] },
      { times: 7, hands: ['triple7'] },
    ]);
  });

  it('leaves out hands that are off or pay the normal amount', () => {
    const { specials } = DEFAULT_RULES;
    const rules = {
      ...DEFAULT_RULES,
      specials: { ...specials, triple7: { enabled: false, multiplier: 7 }, banBan: { enabled: true, multiplier: 1 } },
    };
    expect(payouts(rules).map((p) => p.times)).toEqual([2]);
  });

  it('must be sensible', () => {
    expect(validateRules(DEFAULT_RULES)).toEqual([]);
    expect(validateRules({ ...DEFAULT_RULES, minBet: 500, maxBet: 100 })).toEqual([
      'Maximum bet must be at least the minimum',
    ]);
    const specials = { ...DEFAULT_RULES.specials, banLuck: { enabled: true, multiplier: 2.5 } };
    expect(validateRules({ ...DEFAULT_RULES, specials })).toEqual(['Payouts must be whole numbers from 1x to 100x']);
  });
});
