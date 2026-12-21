import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, resolveHand, type BlackjackRules, type Hand } from '../src/index.js';

const t = (total: number): Hand => ({ kind: 'total', total });
const bust: Hand = { kind: 'bust' };
const run: Hand = { kind: 'run' };
const banLuck: Hand = { kind: 'banLuck' };
const banBan: Hand = { kind: 'banBan' };
const triple7: Hand = { kind: 'triple7' };
const fiveCard: Hand = { kind: 'fiveCard' };
const fiveCard21: Hand = { kind: 'fiveCard21' };

const BET = 500; // $5
const rules: BlackjackRules = DEFAULT_RULES;

describe('resolveHand: normal totals', () => {
  it('higher total wins 1x', () => {
    expect(resolveHand(t(20), t(18), BET, rules)).toBe(500);
    expect(resolveHand(t(17), t(19), BET, rules)).toBe(-500);
  });

  it('low totals compare normally when standing under 16 is allowed', () => {
    const lowStand: BlackjackRules = { ...rules, allowStandUnderMin: true };
    expect(resolveHand(t(14), t(13), BET, lowStand)).toBe(500);
    expect(resolveHand(t(14), bust, BET, lowStand)).toBe(500);
  });

  it('equal totals draw', () => {
    expect(resolveHand(t(18), t(18), BET, rules)).toBe(0);
  });
});

describe('resolveHand: busts', () => {
  it('player bust loses 1x', () => {
    expect(resolveHand(bust, t(17), BET, rules)).toBe(-500);
  });

  it('banker bust pays a standing player 1x', () => {
    expect(resolveHand(t(16), bust, BET, rules)).toBe(500);
  });

  it('both bust is a draw', () => {
    expect(resolveHand(bust, bust, BET, rules)).toBe(0);
  });
});

describe('resolveHand: specials pay the winner their multiplier', () => {
  it.each([
    ['Ban Luck', banLuck, 2],
    ['Ban Ban', banBan, 3],
    ['777', triple7, 7],
    ['Five Card', fiveCard, 2],
  ])('player %s beats 21 for %ix', (_name, hand, multiplier) => {
    expect(resolveHand(hand, t(21), BET, rules)).toBe(BET * multiplier);
  });

  it.each([
    ['Ban Luck', banLuck, 2],
    ['Ban Ban', banBan, 3],
    ['777', triple7, 7],
    ['Five Card', fiveCard, 2],
  ])('banker %s collects %ix from everyone', (_name, hand, multiplier) => {
    expect(resolveHand(t(20), hand, BET, rules)).toBe(-BET * multiplier);
  });

  it('player Five Card beats a busted banker at 2x', () => {
    expect(resolveHand(fiveCard, bust, BET, rules)).toBe(1000);
  });

  it('same special on both sides is a draw', () => {
    expect(resolveHand(banLuck, banLuck, BET, rules)).toBe(0);
    expect(resolveHand(banBan, banBan, BET, rules)).toBe(0);
    expect(resolveHand(fiveCard, fiveCard, BET, rules)).toBe(0);
  });

  it('higher special wins at its own multiplier', () => {
    expect(resolveHand(banBan, banLuck, BET, rules)).toBe(1500);
    expect(resolveHand(banLuck, triple7, BET, rules)).toBe(-3500);
  });

  it('Five Card 21 uses its own multiplier and outranks Five Card', () => {
    const withFiveCard21: BlackjackRules = {
      ...rules,
      specials: { ...rules.specials, fiveCard21: { enabled: true, multiplier: 3 } },
    };
    expect(resolveHand(fiveCard21, t(20), BET, withFiveCard21)).toBe(1500);
    expect(resolveHand(fiveCard21, fiveCard, BET, withFiveCard21)).toBe(1500);
  });

  it('uses the multipliers from the house rules', () => {
    const generousHouse: BlackjackRules = {
      ...rules,
      specials: { ...rules.specials, banLuck: { enabled: true, multiplier: 3 } },
    };
    expect(resolveHand(banLuck, t(20), BET, generousHouse)).toBe(1500);
  });
});

describe('resolveHand: normal hands', () => {
  const normal: Hand = { kind: 'normal' };
  it('lose to a banker special at its multiplier', () => {
    expect(resolveHand(normal, banLuck, BET, rules)).toBe(-1000);
  });
  it('beat a busted banker 1x', () => {
    expect(resolveHand(normal, bust, BET, rules)).toBe(500);
  });
});

describe('resolveHand: running at 15', () => {
  it('a player who runs neither wins nor loses', () => {
    expect(resolveHand(run, t(20), BET, rules)).toBe(0);
    expect(resolveHand(run, banLuck, BET, rules)).toBe(0);
  });

  it('a banker who runs voids the round', () => {
    expect(resolveHand(banLuck, run, BET, rules)).toBe(0);
    expect(resolveHand(bust, run, BET, rules)).toBe(0);
  });
});
