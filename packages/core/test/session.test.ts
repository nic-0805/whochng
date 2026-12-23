import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  SessionError,
  applyAction,
  createSession,
  sessionBalances,
  sumBalances,
  upgradeSession,
  type Session,
  type SessionAction,
} from '../src/index.js';

const T0 = 1_700_000_000_000;

function play(...actions: SessionAction[]): Session {
  return actions.reduce(applyAction, createSession(T0));
}

const add = (id: string, name = id, bet?: number): SessionAction =>
  bet === undefined
    ? { type: 'addPlayer', id, name, mascot: 'kitty' }
    : { type: 'addPlayer', id, name, mascot: 'kitty', bet };

const threePlayers = [add('wei', 'Wei'), add('jh', 'Jia Hui', 500), add('marcus', 'Marcus', 200)];

const roundAction = (id: string): SessionAction => ({
  type: 'recordRound',
  id,
  at: T0 + 1,
  bankerHand: { kind: 'total', total: 18 },
  entries: [
    { playerId: 'jh', bet: 500, hand: { kind: 'banLuck' } },
    { playerId: 'marcus', bet: 300, hand: { kind: 'bust' } },
  ],
});

describe('players', () => {
  it('first player becomes the banker', () => {
    const s = play(...threePlayers);
    expect(s.bankerId).toBe('wei');
    expect(s.players.map((p) => p.name)).toEqual(['Wei', 'Jia Hui', 'Marcus']);
  });

  it('new players start at the table minimum bet', () => {
    expect(play(add('a')).players[0]!.bet).toBe(DEFAULT_RULES.minBet);
  });

  it('tidies names and rejects duplicates or blanks', () => {
    expect(play(add('a', '  Ah   Beng ')).players[0]!.name).toBe('Ah Beng');
    expect(() => play(add('a', 'Wei'), add('b', 'wei'))).toThrow('Someone is already called Wei');
    expect(() => play(add('a', '   '))).toThrow('Name cannot be empty');
    expect(() => play(add('a', 'x'.repeat(17)))).toThrow(SessionError);
  });

  it('caps the table at 12', () => {
    const twelve = Array.from({ length: 12 }, (_, i) => add(`p${i}`));
    expect(() => play(...twelve, add('extra'))).toThrow('at most 12');
  });

  it('can remove someone who has not played yet, passing the bank on', () => {
    const s = play(...threePlayers, { type: 'removePlayer', id: 'wei' });
    expect(s.players.map((p) => p.id)).toEqual(['jh', 'marcus']);
    expect(s.bankerId).toBe('jh');
  });

  it('cannot remove someone who has played', () => {
    expect(() => play(...threePlayers, roundAction('r1'), { type: 'removePlayer', id: 'marcus' })).toThrow(
      "Marcus has played a round, so they can't be removed",
    );
  });
});

describe('rounds', () => {
  it('records a round, updates balances and keeps bets sticky', () => {
    const s = play(...threePlayers, roundAction('r1'));
    expect(s.rounds).toHaveLength(1);
    expect(s.rounds[0]!.number).toBe(1);
    const balances = sessionBalances(s);
    expect(Object.fromEntries(balances)).toEqual({ wei: -700, jh: 1000, marcus: -300 });
    expect(sumBalances(balances)).toBe(0);
    // Marcus changed his bet to $3 for that round; it sticks.
    expect(s.players.find((p) => p.id === 'marcus')!.bet).toBe(300);
  });

  it('shows names, not ids, in error messages', () => {
    expect(() =>
      play(...threePlayers, {
        type: 'recordRound',
        id: 'r1',
        at: T0,
        bankerHand: { kind: 'total', total: 18 },
        entries: [{ playerId: 'marcus', bet: 200, hand: { kind: 'fiveCard21' } }],
      }),
    ).toThrow('Marcus: Five Card 21 is turned off in this room');
  });

  it('rejects an empty round and unknown players', () => {
    const base = { type: 'recordRound' as const, id: 'r1', at: T0, bankerHand: { kind: 'bust' as const } };
    expect(() => play(...threePlayers, { ...base, entries: [] })).toThrow('At least one player');
    expect(() =>
      play(...threePlayers, { ...base, entries: [{ playerId: 'ghost', bet: 100, hand: { kind: 'bust' } }] }),
    ).toThrow('not at the table');
  });

  it('edits keep the original banker and rules', () => {
    let s = play(...threePlayers, roundAction('r1'), { type: 'passBank' });
    s = applyAction(s, { type: 'setRules', rules: { ...DEFAULT_RULES, specials: { ...DEFAULT_RULES.specials, banLuck: { enabled: true, multiplier: 5 } } } });
    s = applyAction(s, {
      type: 'editRound',
      id: 'r1',
      at: T0 + 99,
      bankerHand: { kind: 'total', total: 18 },
      entries: [
        { playerId: 'jh', bet: 500, hand: { kind: 'banLuck' } },
        { playerId: 'marcus', bet: 300, hand: { kind: 'total', total: 20 } },
      ],
    });
    expect(s.rounds[0]!.editedAt).toBe(T0 + 99);
    expect(s.rounds[0]!.round.bankerId).toBe('wei');
    // Still 2x, the rule when it was played, not the new 5x.
    expect(Object.fromEntries(sessionBalances(s))).toEqual({ wei: -1300, jh: 1000, marcus: 300 });
  });

  it('deleting a round renumbers the rest', () => {
    const s = play(...threePlayers, roundAction('r1'), roundAction('r2'), roundAction('r3'), {
      type: 'deleteRound',
      id: 'r2',
    });
    expect(s.rounds.map((r) => [r.id, r.number])).toEqual([
      ['r1', 1],
      ['r3', 2],
    ]);
  });
});

describe('banker', () => {
  it('passes the bank around the table in seat order', () => {
    let s = play(...threePlayers);
    const order = [];
    for (let i = 0; i < 4; i++) {
      s = applyAction(s, { type: 'passBank' });
      order.push(s.bankerId);
    }
    expect(order).toEqual(['jh', 'marcus', 'wei', 'jh']);
  });

  it('auto-rotates every N rounds when enabled', () => {
    let s = play(...threePlayers, { type: 'setSettings', settings: { autoRotateEvery: 2 } });
    s = applyAction(s, roundAction('r1'));
    expect(s.bankerId).toBe('wei');
    s = applyAction(s, roundAction('r2'));
    expect(s.bankerId).toBe('jh');
  });

  it('the banker cannot also play', () => {
    expect(() =>
      play(...threePlayers, {
        type: 'recordRound',
        id: 'r1',
        at: T0,
        bankerHand: { kind: 'total', total: 18 },
        entries: [{ playerId: 'wei', bet: 200, hand: { kind: 'bust' } }],
      }),
    ).toThrow('The banker cannot also be a player');
  });
});

describe('upgradeSession', () => {
  it('fills in fields that games saved before rooms existed do not have', () => {
    const current = play(...threePlayers, roundAction('r1'));
    const old = JSON.parse(
      JSON.stringify(current, (key, value) => (key === 'sittingOut' || key === 'flaggedBy' ? undefined : value)),
    ) as Session;
    expect(upgradeSession(old)).toEqual(current);
  });
});

describe('rules and bets', () => {
  it('raising the minimum bet lifts bets that are now too low', () => {
    const s = play(...threePlayers, { type: 'setRules', rules: { ...DEFAULT_RULES, minBet: 300 } });
    expect(s.players.map((p) => p.bet)).toEqual([300, 500, 300]);
  });

  it('rejects bets outside the table limits', () => {
    const s = play(...threePlayers, { type: 'setRules', rules: { ...DEFAULT_RULES, maxBet: 1000 } });
    expect(() => applyAction(s, { type: 'setBet', playerId: 'jh', bet: 2000 })).toThrow('above the table maximum');
    expect(() => applyAction(s, { type: 'setBet', playerId: 'jh', bet: 50 })).toThrow('below the table minimum');
  });

  it('rejects invalid rules', () => {
    expect(() =>
      play({ type: 'setRules', rules: { ...DEFAULT_RULES, minStand: 30 } }),
    ).toThrow('minStand');
  });
});
