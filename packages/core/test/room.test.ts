import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_RULES,
  applyRoomAction,
  createRoom,
  describeChange,
  joinRoom,
  nextInSeat,
  normalizeRoomCode,
  sessionBalances,
  sumBalances,
  type Outcome,
  type Room,
  type RoomAction,
} from '../src/index.js';

const NOW = 1_800_000_000_000;

/** Wei creates the room (host, and first banker); Jia Hui and Marcus join. */
function newRoom(): Room {
  let room = createRoom('BCDF', NOW);
  room = joinRoom(room, { id: 'wei', name: 'Wei', mascot: 'kitty' }, NOW);
  room = joinRoom(room, { id: 'jh', name: 'Jia Hui', mascot: 'caishen' }, NOW);
  return joinRoom(room, { id: 'marcus', name: 'Marcus', mascot: 'ahpek' }, NOW);
}

const everyone = () => true;
const act = (room: Room, actorId: string, action: RoomAction, isOnline: (id: string) => boolean = everyone) =>
  applyRoomAction(room, action, { actorId, now: NOW, isOnline });

const started = () => act(newRoom(), 'wei', { type: 'startGame' });
/** Host is Wei, but Jia Hui has the bank. */
const jiaHuiBanks = () => act(started(), 'wei', { type: 'setBanker', playerId: 'jh' });

const tap = (roundId: string, playerId: string, outcome: Outcome, times = 1): RoomAction => ({
  type: 'setResults',
  roundId,
  results: [{ playerId, outcome, times }],
});
/** Jia Hui has tapped; Marcus hasn't. */
const midRound = () => act(started(), 'jh', tap('1', 'jh', 'won', 2));
const played = () => act(midRound(), 'marcus', tap('1', 'marcus', 'lost'));

describe('room codes', () => {
  it.each([
    ['bcdf', 'BCDF'],
    [' bc-df ', 'BCDF'],
    ['B C D F', 'BCDF'],
  ])('accepts %j', (input, code) => expect(normalizeRoomCode(input)).toBe(code));

  it.each(['', 'BCD', 'BCDFG', 'ABCD', 'BC1F', 'BCÐF'])('rejects %j', (input) =>
    expect(normalizeRoomCode(input)).toBeNull(),
  );
});

describe('getting started', () => {
  it('makes the first person host and banker', () => {
    expect(newRoom()).toMatchObject({ hostId: 'wei', phase: 'lobby', session: { bankerId: 'wei' } });
  });

  it('only the host starts, and not alone', () => {
    expect(() => act(newRoom(), 'jh', { type: 'startGame' })).toThrow('Only the host');
    const alone = joinRoom(createRoom('BCDF', NOW), { id: 'wei', name: 'Wei', mascot: 'kitty' }, NOW);
    expect(() => act(alone, 'wei', { type: 'startGame' })).toThrow('at least 2 players');
    expect(started().phase).toBe('playing');
  });

  it('ignores people who are not in the room', () => {
    expect(() => act(started(), 'stranger', { type: 'passBank' })).toThrow('You are not in this room');
  });
});

describe('bets', () => {
  it('you can only change your own', () => {
    const room = act(started(), 'jh', { type: 'setBet', playerId: 'jh', bet: 500 });
    expect(room.session.players[1]!.bet).toBe(500);
    expect(() => act(room, 'marcus', { type: 'setBet', playerId: 'jh', bet: 100 })).toThrow('your own bet');
    expect(() => act(room, 'wei', { type: 'setBet', playerId: 'jh', bet: 100 })).toThrow('your own bet');
  });

  it('stay put from the first result until yours is in, so nobody raises after seeing how it goes', () => {
    const raise: RoomAction = { type: 'setBet', playerId: 'marcus', bet: 5000 };
    expect(() => act(midRound(), 'marcus', raise)).toThrow('Change your bet after this round');
    // Jia Hui's result is in, so this is for the next round.
    const room = act(midRound(), 'jh', { type: 'setBet', playerId: 'jh', bet: 500 });
    expect(Object.fromEntries(sessionBalances(room.session))).toMatchObject({ jh: 200 });
  });
});

describe('results', () => {
  it('everyone taps their own, and the last one ends the round', () => {
    expect(midRound().session.rounds).toHaveLength(0);
    const { session } = played();
    expect(session.rounds).toMatchObject([{ id: '1', playedAt: NOW }]);
    expect(Object.fromEntries(sessionBalances(session))).toEqual({ wei: -100, jh: 200, marcus: -100 });
  });

  it("you cannot tap or take back someone else's", () => {
    expect(() => act(started(), 'marcus', tap('1', 'jh', 'lost'))).toThrow('your own result');
    expect(() => act(midRound(), 'marcus', { type: 'clearResult', roundId: '1', playerId: 'jh' })).toThrow('your own');
  });

  it('the banker and the host can tap for anyone', () => {
    const room = act(jiaHuiBanks(), 'jh', tap('1', 'marcus', 'lost'));
    const done = act(room, 'wei', tap('1', 'wei', 'won'));
    expect(done.session.rounds[0]!.round).toMatchObject({
      bankerId: 'jh',
      entries: [{ playerId: 'wei' }, { playerId: 'marcus' }],
    });
    expect(act(jiaHuiBanks(), 'wei', tap('1', 'marcus', 'won')).session.open.entries).toHaveLength(1);
  });

  it('nothing can be tapped in the waiting room', () => {
    expect(() => act(newRoom(), 'jh', tap('1', 'jh', 'won'))).toThrow('not started');
  });

  it('tapping twice (bad signal) counts once, even if the round ended in between', () => {
    const room = played();
    expect(act(room, 'marcus', tap('1', 'marcus', 'lost'))).toBe(room);
  });
});

describe('fixing and flagging rounds', () => {
  const flag: RoomAction = { type: 'flagRound', id: '1', playerId: 'marcus', flagged: true };
  const secondRound = () => act(act(played(), 'jh', tap('2', 'jh', 'won')), 'marcus', tap('2', 'marcus', 'won'));

  it('you can fix your own result in the round that just finished, but not older ones', () => {
    const room = act(played(), 'marcus', tap('1', 'marcus', 'won'));
    expect(room.session.rounds[0]!.editedAt).toBe(NOW);
    expect(Object.fromEntries(sessionBalances(room.session))).toMatchObject({ marcus: 100 });
    expect(() => act(played(), 'marcus', tap('1', 'jh', 'lost'))).toThrow('Only the banker');
    expect(() => act(secondRound(), 'marcus', tap('1', 'marcus', 'won'))).toThrow('Only the banker');
    expect(act(secondRound(), 'wei', tap('1', 'marcus', 'won')).session.rounds[0]!.editedAt).toBe(NOW);
  });

  it('you cannot quietly change the bet of a finished round', () => {
    const cheaper: RoomAction = {
      type: 'setResults',
      roundId: '1',
      results: [{ playerId: 'marcus', outcome: 'lost', times: 1, bet: 50 }],
    };
    expect(() => act(played(), 'marcus', cheaper)).toThrow('Only the banker can change a past bet');
    expect(Object.fromEntries(sessionBalances(act(played(), 'wei', cheaper).session))).toMatchObject({ marcus: -50 });
  });

  it('anyone can flag a round, and take back only their own flag', () => {
    let room = act(played(), 'marcus', flag);
    expect(room.session.rounds[0]!.flaggedBy).toEqual(['marcus']);
    expect(() => act(room, 'jh', { ...flag, flagged: false } as RoomAction)).toThrow('for yourself');
    room = act(room, 'marcus', { ...flag, flagged: false } as RoomAction);
    expect(room.session.rounds[0]!.flaggedBy).toEqual([]);
  });

  it('fixing a round clears its flags', () => {
    const flagged = act(played(), 'marcus', flag);
    expect(act(flagged, 'wei', tap('1', 'marcus', 'draw')).session.rounds[0]!).toMatchObject({ flaggedBy: [] });
  });

  it('players cannot delete rounds, take people out or dismiss flags', () => {
    for (const action of [
      { type: 'clearResult', roundId: '1', playerId: 'marcus' },
      { type: 'deleteRound', id: '1' },
      { type: 'clearFlags', id: '1' },
    ] satisfies RoomAction[]) {
      expect(() => act(played(), 'marcus', action)).toThrow('Only the banker can change a past round');
    }
  });

  it('whoever banked a round can still fix it after passing the bank', () => {
    let room = act(secondRound(), 'wei', { type: 'setHost', playerId: 'marcus' });
    room = act(room, 'wei', { type: 'passBank' });
    expect(act(room, 'wei', tap('1', 'marcus', 'draw')).session.rounds[0]!.editedAt).toBe(NOW);
  });
});

describe('house rules', () => {
  const higherMin = { ...DEFAULT_RULES, minBet: 200 };
  const { specials } = DEFAULT_RULES;
  const noFiveCard = { ...DEFAULT_RULES, specials: { ...specials, fiveCard: { enabled: false, multiplier: 2 } } };
  const bigBanLuck = {
    ...DEFAULT_RULES,
    specials: { ...specials, banLuck: { enabled: true, multiplier: 5 } },
  };

  it('the host sets everything; the banker only the bet limits', () => {
    expect(act(jiaHuiBanks(), 'wei', { type: 'setRules', rules: noFiveCard }).session.rules).toEqual(noFiveCard);
    expect(act(jiaHuiBanks(), 'jh', { type: 'setRules', rules: higherMin }).session.rules.minBet).toBe(200);
    for (const rules of [noFiveCard, bigBanLuck]) {
      expect(() => act(jiaHuiBanks(), 'jh', { type: 'setRules', rules })).toThrow('only change the bet limits');
    }
    expect(() => act(jiaHuiBanks(), 'marcus', { type: 'setRules', rules: higherMin })).toThrow('Only the host');
  });

  it('cannot change mid-round', () => {
    expect(() => act(midRound(), 'wei', { type: 'setRules', rules: higherMin })).toThrow('Finish this round first');
  });
});

describe('host', () => {
  it('can be handed over', () => {
    expect(act(started(), 'wei', { type: 'setHost', playerId: 'jh' }).hostId).toBe('jh');
    expect(() => act(started(), 'jh', { type: 'setHost', playerId: 'jh' })).toThrow('Only the host');
  });

  it('can be taken over only while the host is disconnected', () => {
    expect(() => act(started(), 'jh', { type: 'claimHost' })).toThrow('Wei is still connected');
    expect(act(started(), 'jh', { type: 'claimHost' }, (id) => id !== 'wei').hostId).toBe('jh');
  });

  it('passes to someone online when the host leaves', () => {
    const room = act(newRoom(), 'wei', { type: 'removePlayer', id: 'wei' }, (id) => id !== 'jh');
    expect(room).toMatchObject({ hostId: 'marcus', session: { bankerId: 'jh' } });
  });

  it('only the host can remove someone else', () => {
    expect(() => act(newRoom(), 'jh', { type: 'removePlayer', id: 'marcus' })).toThrow('Only the host');
    expect(act(newRoom(), 'wei', { type: 'removePlayer', id: 'marcus' }).session.players).toHaveLength(2);
  });
});

describe('sitting out', () => {
  it('skips people sitting out when passing the bank', () => {
    const room = act(started(), 'jh', { type: 'setSittingOut', playerId: 'jh', sittingOut: true });
    expect(act(room, 'wei', { type: 'passBank' }).session.bankerId).toBe('marcus');
    expect(nextInSeat(room.session.players, 'marcus')).toBe('wei');
  });

  it('the banker has to pass the bank first', () => {
    expect(() => act(started(), 'wei', { type: 'setSittingOut', playerId: 'wei', sittingOut: true })).toThrow(
      'Pass the bank',
    );
  });

  it('taking the bank means you are back in', () => {
    let room = act(started(), 'jh', { type: 'setSittingOut', playerId: 'jh', sittingOut: true });
    room = act(room, 'wei', { type: 'setBanker', playerId: 'jh' });
    expect(room.session.players[1]!.sittingOut).toBe(false);
  });
});

describe('describeChange', () => {
  const say = (room: Room, actorId: string, action: RoomAction) =>
    describeChange(room, act(room, actorId, action), action, actorId);

  it('names who did what', () => {
    expect(say(started(), 'wei', { type: 'passBank' })).toBe('Jia Hui has the bank');
    expect(say(played(), 'wei', { type: 'deleteRound', id: '1' })).toBe('Wei deleted round 1');
    expect(say(played(), 'marcus', { type: 'flagRound', id: '1', playerId: 'marcus', flagged: true })).toBe(
      'Marcus flagged round 1',
    );
  });

  it('announces bet changes, so nobody raises in secret', () => {
    const raise: RoomAction = { type: 'setBet', playerId: 'jh', bet: 1000 };
    expect(say(started(), 'jh', raise)).toBe('Jia Hui changed their bet to $10');
    expect(say(midRound(), 'jh', raise)).toBe("Jia Hui's next bet is $10");
  });

  it('stays quiet about normal taps, but not about changing the past', () => {
    expect(say(started(), 'jh', tap('1', 'jh', 'won'))).toBeNull();
    expect(say(midRound(), 'marcus', tap('1', 'marcus', 'lost'))).toBeNull();
    expect(say(played(), 'marcus', tap('1', 'marcus', 'won', 3))).toBe('Marcus changed their round 1 result: won $3');
    expect(say(played(), 'wei', tap('1', 'marcus', 'draw'))).toBe("Wei changed Marcus's round 1 result: draw");
  });
});

describe('whatever anyone tries', () => {
  const ids = fc.constantFrom('wei', 'jh', 'marcus', 'stranger');
  const actions: fc.Arbitrary<RoomAction> = fc.oneof(
    fc.constantFrom<RoomAction>(
      { type: 'startGame' },
      { type: 'passBank' },
      { type: 'claimHost' },
      { type: 'deleteRound', id: '1' },
    ),
    fc
      .tuple(fc.constantFrom('1', '2', '3'), ids, fc.constantFrom<Outcome>('won', 'lost', 'draw'))
      .map(([roundId, playerId, outcome]) => tap(roundId, playerId, outcome)),
    fc.record({ type: fc.constant('clearResult' as const), roundId: fc.constantFrom('1', '2'), playerId: ids }),
    fc.record({ type: fc.constant('setBet' as const), playerId: ids, bet: fc.integer({ min: -5, max: 900 }) }),
    fc.record({ type: fc.constant('setBanker' as const), playerId: ids }),
    fc.record({ type: fc.constant('setHost' as const), playerId: ids }),
    fc.record({ type: fc.constant('removePlayer' as const), id: ids }),
    fc.record({ type: fc.constant('setSittingOut' as const), playerId: ids, sittingOut: fc.boolean() }),
  );

  it('the room stays consistent', () => {
    fc.assert(
      fc.property(fc.array(fc.tuple(ids, actions, fc.boolean()), { maxLength: 40 }), (steps) => {
        let room = newRoom();
        for (const [actor, action, online] of steps) {
          try {
            room = act(room, actor, action, () => online);
          } catch (error) {
            expect((error as Error).name).toBe('SessionError');
          }
          const seated = room.session.players.map((p) => p.id);
          expect(sumBalances(sessionBalances(room.session))).toBe(0);
          if (seated.length > 0) {
            expect(seated).toContain(room.hostId);
            expect(seated).toContain(room.session.bankerId);
          }
          if (seated.length < 2) expect(room.phase).toBe('lobby');
        }
      }),
    );
  });
});
