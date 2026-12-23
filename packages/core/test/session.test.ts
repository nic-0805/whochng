import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  SessionError,
  applyAction,
  createSession,
  sessionBalances,
  waitingFor,
  type Outcome,
  type Session,
  type SessionAction,
} from '../src/index.js';

const T0 = 1_700_000_000_000;

const apply = (session: Session, ...actions: SessionAction[]): Session =>
  actions.reduce((s, action) => applyAction(s, action, T0 + 1), session);
const play = (...actions: SessionAction[]): Session => apply(createSession(T0), ...actions);

const add = (id: string, name = id, bet?: number): SessionAction =>
  bet === undefined
    ? { type: 'addPlayer', id, name, mascot: 'kitty' }
    : { type: 'addPlayer', id, name, mascot: 'kitty', bet };
const tap = (roundId: string, playerId: string, outcome: Outcome, times = 1): SessionAction => ({
  type: 'setResults',
  roundId,
  results: [{ playerId, outcome, times }],
});
const fullRound = (roundId: string): SessionAction[] => [tap(roundId, 'jh', 'won', 2), tap(roundId, 'marcus', 'lost')];
const totals = (session: Session) => Object.fromEntries(sessionBalances(session));

/** Wei has the bank. Jia Hui bets $5, Marcus $2. */
const threePlayers = [add('wei', 'Wei'), add('jh', 'Jia Hui', 500), add('marcus', 'Marcus', 200)];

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
    expect(() => play(...threePlayers, ...fullRound('1'), { type: 'removePlayer', id: 'marcus' })).toThrow(
      "Marcus has played a round, so they can't be removed",
    );
  });
});

describe('the open round', () => {
  it('handles a banker who opens people one at a time and draws in between', () => {
    // Me: 16. Charlie shows 25, so he loses. Bob shows 20, so he wins. I draw and bust at 26, so Alice wins.
    let s = play(add('me'), add('alice', 'Alice', 500), add('bob', 'Bob', 500), add('charlie', 'Charlie', 500));
    s = apply(s, tap('1', 'charlie', 'lost'), tap('1', 'bob', 'won'));
    expect(waitingFor(s).map((p) => p.name)).toEqual(['Alice']);
    expect(s.rounds).toHaveLength(0);
    s = apply(s, tap('1', 'alice', 'won'));
    expect(s.rounds).toHaveLength(1);
    expect(totals(s)).toEqual({ me: -500, alice: 500, bob: 500, charlie: -500 });
  });

  it('moves the totals with every tap, always adding up to zero', () => {
    const s = play(...threePlayers, tap('1', 'jh', 'won', 2));
    expect(totals(s)).toEqual({ wei: -1000, jh: 1000, marcus: 0 });
  });

  it('files itself once everyone is in, and opens the next', () => {
    const s = play(...threePlayers, ...fullRound('1'));
    expect(s.rounds).toMatchObject([{ id: '1', number: 1, playedAt: T0 + 1, editedAt: null }]);
    expect(s.open).toEqual({ id: '2', entries: [], joinedLate: [] });
    expect(waitingFor(s)).toHaveLength(2);
  });

  it('a wrong tap can be changed or taken back before the round ends', () => {
    let s = play(...threePlayers, tap('1', 'jh', 'won'), tap('1', 'jh', 'lost', 3));
    expect(totals(s)).toMatchObject({ jh: -1500 });
    s = apply(s, { type: 'clearResult', roundId: '1', playerId: 'jh' });
    expect(totals(s)).toEqual({ wei: 0, jh: 0, marcus: 0 });
  });

  it("uses the bet from when the result came in, not the next round's", () => {
    let s = play(...threePlayers, tap('1', 'jh', 'won'), { type: 'setBet', playerId: 'jh', bet: 1000 });
    s = apply(s, tap('1', 'jh', 'lost'));
    expect(totals(s)).toMatchObject({ jh: -500 });
    // Taking the tap back brings the old bet back too, so it can't be used to raise after the fact.
    s = apply(s, { type: 'clearResult', roundId: '1', playerId: 'jh' }, tap('1', 'jh', 'won'));
    expect(totals(s)).toMatchObject({ jh: 500 });
  });

  it('"everyone else lost" leaves alone those who already tapped', () => {
    const s = play(...threePlayers, tap('1', 'jh', 'draw'), {
      type: 'setResults',
      roundId: '1',
      onlyMissing: true,
      results: ['jh', 'marcus'].map((playerId) => ({ playerId, outcome: 'lost' as const, times: 2 })),
    });
    expect(totals(s)).toEqual({ wei: 400, jh: 0, marcus: -400 });
  });

  it('does not wait for people sitting out or arriving mid-round', () => {
    let s = play(...threePlayers, tap('1', 'jh', 'won'), add('late', 'Late'));
    expect(waitingFor(s).map((p) => p.id)).toEqual(['marcus']);
    s = apply(s, { type: 'setSittingOut', playerId: 'marcus', sittingOut: true });
    expect(s.rounds).toHaveLength(1);
    expect(s.rounds[0]!.round.entries.map((e) => e.playerId)).toEqual(['jh']);
    // From the next round the newcomer counts like anyone else.
    expect(waitingFor(s).map((p) => p.id)).toEqual(['jh', 'late']);
  });

  it('someone who arrived mid-round is waited for if that round is taken back', () => {
    const s = play(...threePlayers, tap('1', 'jh', 'won'), add('late', 'Late'), {
      type: 'clearResult',
      roundId: '1',
      playerId: 'jh',
    });
    expect(waitingFor(s).map((p) => p.id)).toEqual(['jh', 'marcus', 'late']);
  });

  it('refuses results that make no sense', () => {
    const at =
      (...actions: SessionAction[]) =>
      () =>
        play(...threePlayers, ...actions);
    expect(at(tap('1', 'wei', 'won'))).toThrow("comes from everyone else's");
    expect(at(tap('1', 'ghost', 'won'))).toThrow('not at the table');
    expect(at(tap('1', 'jh', 'won', 50))).toThrow("This table doesn't pay 50x");
    expect(at(tap('9', 'jh', 'won'))).toThrow('no longer exists');
    expect(at({ type: 'setResults', roundId: '1', results: [] })).toThrow('No results');
  });

  it('the bank cannot move and nobody can leave halfway', () => {
    const half = play(...threePlayers, tap('1', 'jh', 'won'));
    for (const action of [
      { type: 'passBank' },
      { type: 'setBanker', playerId: 'jh' },
      { type: 'removePlayer', id: 'marcus' },
    ] satisfies SessionAction[]) {
      expect(() => apply(half, action)).toThrow('Finish this round first');
    }
  });
});

describe('past rounds', () => {
  it('can be corrected, keeping the original banker and bet', () => {
    let s = play(
      ...threePlayers,
      ...fullRound('1'),
      { type: 'passBank' },
      { type: 'setBet', playerId: 'jh', bet: 900 },
    );
    s = applyAction(s, tap('1', 'jh', 'lost'), T0 + 99);
    expect(s.rounds[0]).toMatchObject({ editedAt: T0 + 99, round: { bankerId: 'wei' } });
    expect(totals(s)).toEqual({ wei: 700, jh: -500, marcus: -200 });
  });

  it('the bet can be corrected too', () => {
    const s = play(...threePlayers, ...fullRound('1'), {
      type: 'setResults',
      roundId: '1',
      results: [{ playerId: 'marcus', outcome: 'lost', times: 1, bet: 1000 }],
    });
    expect(totals(s)).toMatchObject({ marcus: -1000 });
  });

  it('the same tap arriving twice changes nothing', () => {
    const s = play(...threePlayers, ...fullRound('1'));
    expect(apply(s, tap('1', 'marcus', 'lost'))).toBe(s);
  });

  it('a payout that has since been turned off still stands', () => {
    const specials = { ...DEFAULT_RULES.specials, triple7: { enabled: false, multiplier: 7 } };
    const s = play(...threePlayers, tap('1', 'jh', 'won', 7), tap('1', 'marcus', 'lost'), {
      type: 'setRules',
      rules: { ...DEFAULT_RULES, specials },
    });
    expect(totals(apply(s, tap('1', 'jh', 'lost', 7)))).toMatchObject({ jh: -3500 });
    expect(() => apply(s, tap('1', 'marcus', 'lost', 7))).toThrow("doesn't pay 7x");
  });

  it('someone who was not playing can be taken out, but not the last person', () => {
    const s = play(...threePlayers, ...fullRound('1'), { type: 'clearResult', roundId: '1', playerId: 'jh' });
    expect(totals(s)).toEqual({ wei: 200, jh: 0, marcus: -200 });
    expect(() => apply(s, { type: 'clearResult', roundId: '1', playerId: 'marcus' })).toThrow('Delete it instead');
  });

  it('deleting a round renumbers the rest and never reuses an id', () => {
    const s = play(...threePlayers, ...fullRound('1'), ...fullRound('2'), ...fullRound('3'), {
      type: 'deleteRound',
      id: '2',
    });
    expect(s.rounds.map((r) => [r.id, r.number])).toEqual([
      ['1', 1],
      ['3', 2],
    ]);
    expect(s.open.id).toBe('4');
  });
});

describe('banker', () => {
  it('passes the bank around the table in seat order', () => {
    let s = play(...threePlayers);
    const order = [];
    for (let i = 0; i < 4; i++) {
      s = apply(s, { type: 'passBank' });
      order.push(s.bankerId);
    }
    expect(order).toEqual(['jh', 'marcus', 'wei', 'jh']);
  });

  it('auto-rotates every N rounds when enabled', () => {
    let s = play(...threePlayers, { type: 'setSettings', settings: { autoRotateEvery: 2 } }, ...fullRound('1'));
    expect(s.bankerId).toBe('wei');
    s = apply(s, ...fullRound('2'));
    expect(s.bankerId).toBe('jh');
  });
});

describe('rules and bets', () => {
  it('raising the minimum bet lifts bets that are now too low', () => {
    const s = play(...threePlayers, { type: 'setRules', rules: { ...DEFAULT_RULES, minBet: 300 } });
    expect(s.players.map((p) => p.bet)).toEqual([300, 500, 300]);
  });

  it('rejects bets outside the table limits', () => {
    const s = play(...threePlayers, { type: 'setRules', rules: { ...DEFAULT_RULES, maxBet: 1000 } });
    expect(() => apply(s, { type: 'setBet', playerId: 'jh', bet: 2000 })).toThrow('above the table maximum');
    expect(() => apply(s, { type: 'setBet', playerId: 'jh', bet: 50 })).toThrow('below the table minimum');
  });

  it('rejects invalid rules', () => {
    expect(() => play({ type: 'setRules', rules: { ...DEFAULT_RULES, minBet: -1 } })).toThrow('Minimum bet');
  });
});
