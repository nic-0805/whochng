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
  type Room,
  type RoomAction,
} from '../src/index.js';

const NOW = 1_800_000_000_000;

/** Wei creates the room (host, and first banker); Jia Hui and Marcus join. */
function newRoom(): Room {
  let room = createRoom('BCDF', NOW);
  room = joinRoom(room, { id: 'wei', name: 'Wei', mascot: 'kitty' });
  room = joinRoom(room, { id: 'jh', name: 'Jia Hui', mascot: 'caishen' });
  return joinRoom(room, { id: 'marcus', name: 'Marcus', mascot: 'ahpek' });
}

const everyone = () => true;
const act = (room: Room, actorId: string, action: RoomAction, isOnline: (id: string) => boolean = everyone) =>
  applyRoomAction(room, action, { actorId, now: NOW, isOnline });

const started = () => act(newRoom(), 'wei', { type: 'startGame' });
const dealt = () => act(started(), 'wei', { type: 'lockBets' });
/** Host is Wei, but Jia Hui has the bank. */
const jiaHuiBanks = () => act(started(), 'wei', { type: 'setBanker', playerId: 'jh' });

const save = (id: string): RoomAction => ({
  type: 'recordRound',
  id,
  at: 0,
  bankerHand: { kind: 'total', total: 18 },
  entries: [
    { playerId: 'jh', bet: 100, hand: { kind: 'banLuck' } },
    { playerId: 'marcus', bet: 100, hand: { kind: 'bust' } },
  ],
});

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
    const alone = joinRoom(createRoom('BCDF', NOW), { id: 'wei', name: 'Wei', mascot: 'kitty' });
    expect(() => act(alone, 'wei', { type: 'startGame' })).toThrow('at least 2 players');
    expect(started().phase).toBe('betting');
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

  it('locks once cards are dealt, so nobody changes a bet after seeing their hand', () => {
    expect(() => act(dealt(), 'jh', { type: 'setBet', playerId: 'jh', bet: 5000 })).toThrow('Bets are locked');
    const reopened = act(dealt(), 'wei', { type: 'unlockBets' });
    expect(act(reopened, 'jh', { type: 'setBet', playerId: 'jh', bet: 500 }).phase).toBe('betting');
  });

  it('players cannot lock or unlock', () => {
    expect(() => act(started(), 'jh', { type: 'lockBets' })).toThrow('Only the banker');
    expect(() => act(dealt(), 'jh', { type: 'unlockBets' })).toThrow('Only the banker');
  });
});

describe('results', () => {
  it('the banker saves a round and betting opens again', () => {
    const room = act(dealt(), 'wei', save('r1'));
    expect(room.phase).toBe('betting');
    expect(Object.fromEntries(sessionBalances(room.session))).toEqual({ wei: -100, jh: 200, marcus: -100 });
  });

  it('uses the server clock, not the time the phone sent', () => {
    expect(act(dealt(), 'wei', save('r1')).session.rounds[0]!.playedAt).toBe(NOW);
  });

  it('players cannot enter results', () => {
    expect(() => act(dealt(), 'marcus', save('r1'))).toThrow('Only the banker can enter results');
  });

  it('the host can step in for the banker', () => {
    const room = act(jiaHuiBanks(), 'wei', { type: 'lockBets' });
    const saved = act(room, 'wei', {
      type: 'recordRound',
      id: 'r1',
      at: 0,
      bankerHand: { kind: 'bust' },
      entries: [{ playerId: 'wei', bet: 100, hand: { kind: 'normal' } }],
    });
    expect(saved.session.rounds[0]!.round.bankerId).toBe('jh');
  });

  it('saving the same round twice (bad signal) counts once', () => {
    const once = act(dealt(), 'wei', save('r1'));
    expect(act(once, 'wei', save('r1'))).toBe(once);
  });

  it('two people saving the same deal counts once', () => {
    const once = act(dealt(), 'wei', save('r1'));
    expect(() => act(once, 'wei', save('r2'))).toThrow('already saved');
  });
});

describe('fixing and flagging rounds', () => {
  const played = () => act(dealt(), 'wei', save('r1'));
  const fix: RoomAction = { ...save('r1'), type: 'editRound' } as RoomAction;

  it('anyone can flag a round, and take back only their own flag', () => {
    let room = act(played(), 'marcus', { type: 'flagRound', id: 'r1', playerId: 'marcus', flagged: true });
    expect(room.session.rounds[0]!.flaggedBy).toEqual(['marcus']);
    expect(() => act(room, 'jh', { type: 'flagRound', id: 'r1', playerId: 'marcus', flagged: false })).toThrow(
      'for yourself',
    );
    room = act(room, 'marcus', { type: 'flagRound', id: 'r1', playerId: 'marcus', flagged: false });
    expect(room.session.rounds[0]!.flaggedBy).toEqual([]);
  });

  it('editing a round clears its flags', () => {
    const flagged = act(played(), 'marcus', { type: 'flagRound', id: 'r1', playerId: 'marcus', flagged: true });
    const fixed = act(flagged, 'wei', fix).session.rounds[0]!;
    expect(fixed).toMatchObject({ flaggedBy: [], editedAt: NOW });
  });

  it('players cannot edit, delete or dismiss flags', () => {
    for (const action of [fix, { type: 'deleteRound', id: 'r1' }, { type: 'clearFlags', id: 'r1' }] as RoomAction[]) {
      expect(() => act(played(), 'marcus', action)).toThrow('Only the banker can change a past round');
    }
  });

  it('whoever banked a round can still fix it after passing the bank', () => {
    let room = act(played(), 'wei', { type: 'setHost', playerId: 'marcus' });
    room = act(room, 'wei', { type: 'passBank' });
    expect(act(room, 'wei', fix).session.rounds[0]!.editedAt).toBe(NOW);
  });
});

describe('house rules', () => {
  const higherMin = { ...DEFAULT_RULES, minBet: 200 };
  const noRunning = { ...DEFAULT_RULES, playerCanRun: false };
  const bigBanLuck = {
    ...DEFAULT_RULES,
    specials: { ...DEFAULT_RULES.specials, banLuck: { enabled: true, multiplier: 5 } },
  };

  it('the host sets everything; the banker only the bet limits', () => {
    expect(act(jiaHuiBanks(), 'wei', { type: 'setRules', rules: noRunning }).session.rules.playerCanRun).toBe(false);
    expect(act(jiaHuiBanks(), 'jh', { type: 'setRules', rules: higherMin }).session.rules.minBet).toBe(200);
    for (const rules of [noRunning, bigBanLuck]) {
      expect(() => act(jiaHuiBanks(), 'jh', { type: 'setRules', rules })).toThrow('only change the bet limits');
    }
    expect(() => act(jiaHuiBanks(), 'marcus', { type: 'setRules', rules: higherMin })).toThrow('Only the host');
  });

  it('cannot change while cards are out', () => {
    expect(() => act(dealt(), 'wei', { type: 'setRules', rules: higherMin })).toThrow('Finish this round first');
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
    const played = act(dealt(), 'wei', save('r1'));
    expect(say(played, 'wei', { type: 'deleteRound', id: 'r1' })).toBe('Wei deleted round 1');
    expect(say(played, 'marcus', { type: 'flagRound', id: 'r1', playerId: 'marcus', flagged: true })).toBe(
      'Marcus flagged round 1',
    );
    expect(say(started(), 'jh', { type: 'setBet', playerId: 'jh', bet: 300 })).toBeNull();
  });
});

describe('whatever anyone tries', () => {
  const ids = fc.constantFrom('wei', 'jh', 'marcus', 'stranger');
  const actions: fc.Arbitrary<RoomAction> = fc.oneof(
    fc.constantFrom<RoomAction>(
      { type: 'startGame' },
      { type: 'lockBets' },
      { type: 'unlockBets' },
      { type: 'passBank' },
      { type: 'claimHost' },
      save('r1'),
      save('r2'),
      { type: 'deleteRound', id: 'r1' },
    ),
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
