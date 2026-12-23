import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createSession,
  sessionAwards,
  sessionBalances,
  type Award,
  type AwardId,
  type Outcome,
  type ResultInput,
  type Session,
  type SessionAction,
} from '../src/index.js';

const apply = (session: Session, ...actions: SessionAction[]): Session =>
  actions.reduce((s, action) => applyAction(s, action, 0), session);

/** Sit people down in this order. Everyone bets $5 unless a mark says otherwise. */
const join = (session: Session, ...names: string[]): Session =>
  apply(session, ...names.map((n) => ({ type: 'addPlayer' as const, id: n, name: n, mascot: 'kitty', bet: 500 })));
const table = (...names: string[]): Session => join(createSession(0), ...names);

const OUTCOMES: Record<string, Outcome> = { W: 'won', L: 'lost', D: 'draw' };

/**
 * Play rounds from a score sheet. One line per round, one mark per person in seating order:
 * B banker, W won, L lost, D draw, - not playing, ? hasn't tapped yet (leaves the round open).
 * W3 is a win at 3x, and L@20 is a loss with a $20 bet.
 */
function play(session: Session, ...lines: string[]): Session {
  return lines.reduce((s, line) => {
    const marks = line.split(' ').map((mark, i) => ({ mark, id: s.players[i]!.id }));
    const before: SessionAction[] = [{ type: 'setBanker', playerId: marks.find((m) => m.mark === 'B')!.id }];
    const results: ResultInput[] = [];
    for (const { mark, id } of marks) {
      before.push({ type: 'setSittingOut', playerId: id, sittingOut: mark === '-' });
      const [, letter, times = '1', bet = '5'] = /^([WLD])(\d+)?(?:@([\d.]+))?$/.exec(mark) ?? [];
      if (!letter) continue;
      before.push({ type: 'setBet', playerId: id, bet: Math.round(Number(bet) * 100) });
      results.push({ playerId: id, outcome: OUTCOMES[letter]!, times: Number(times) });
    }
    return apply(s, ...before, { type: 'setResults', roundId: s.open.id, results });
  }, session);
}

const repeat = (n: number, line: string): string[] => Array.from({ length: n }, () => line);

/** Look one award up with no limit, which also lifts the cap per person, so other awards can't push it out. */
const find = (session: Session, id: AwardId): Award | undefined =>
  sessionAwards(session, Infinity).find((a) => a.id === id);
const summary = (session: Session, id: AwardId) => {
  const award = find(session, id);
  return award && `${award.playerId}: ${award.reason}`;
};

const four = () => table('Wei', 'Jia', 'Marcus', 'Siti');
const five = () => table('Wei', 'Jia', 'Marcus', 'Siti', 'Priya');

describe('biggest winner and loser', () => {
  it('always come first, with real figures', () => {
    const s = play(four(), 'B W L D', 'B W2 L D');
    expect(sessionAwards(s).slice(0, 2)).toEqual([
      { id: 'caiShen', title: 'Cai Shen of the Night', playerId: 'Jia', reason: 'Up $15 after 2 rounds' },
      { id: 'walkingAtm', title: 'Walking ATM', playerId: 'Marcus', reason: 'Down $10 after 2 rounds' },
    ]);
  });

  it('nobody gets anything before the first result', () => {
    expect(sessionAwards(createSession(0))).toEqual([]);
    expect(sessionAwards(four())).toEqual([]);
  });

  it('nobody is the biggest winner or loser if everyone ends even', () => {
    const s = play(four(), 'B W L D', 'B L W D');
    expect([...sessionBalances(s).values()]).toEqual([0, 0, 0, 0]);
    expect(sessionAwards(s)).toEqual([]);
  });
});

describe('Jackpot Ah Pek', () => {
  it('goes to the biggest payout won, not the biggest amount', () => {
    const s = play(four(), 'B W7 L W3@50');
    expect(summary(s, 'jackpotAhPek')).toBe('Jia: Won $35 on a single 7x hand');
  });

  it('needs at least 3x, and losing at 7x is no jackpot', () => {
    expect(summary(play(four(), 'B W3 L D'), 'jackpotAhPek')).toBe('Jia: Won $15 on a single 3x hand');
    expect(find(play(four(), 'B W2 L7 D'), 'jackpotAhPek')).toBeUndefined();
  });
});

describe('From Longkang to Lambo', () => {
  it('goes to someone who was last and ended up', () => {
    const s = play(four(), ...repeat(5, 'B L D D'), ...repeat(8, 'B W D D'));
    expect(summary(s, 'longkangToLambo')).toBe('Jia: Was last on -$25 after round 5, then climbed to +$15');
  });

  it('being last after a few rounds is too early to count', () => {
    const s = play(four(), 'B L D D', 'B L D D', ...repeat(8, 'B W D D'));
    expect(find(s, 'longkangToLambo')).toBeUndefined();
  });

  it('needs a swing of five average bets', () => {
    const slump = [...repeat(4, 'B D D D'), 'B L D D'];
    expect(find(play(four(), ...slump, ...repeat(4, 'B W D D')), 'longkangToLambo')).toBeUndefined();
    expect(find(play(four(), ...slump, ...repeat(5, 'B W D D')), 'longkangToLambo')).toBeDefined();
  });
});

describe('Huat Then Kena', () => {
  it('goes to someone who was leading and ended down', () => {
    const s = play(four(), ...repeat(5, 'B W D D'), ...repeat(8, 'B L D D'));
    expect(summary(s, 'huatThenKena')).toBe('Jia: Was leading on +$25 after round 5, then dropped to -$15');
  });

  it('leading after a few rounds is too early to count', () => {
    const s = play(four(), 'B W D D', 'B W D D', ...repeat(8, 'B L D D'));
    expect(find(s, 'huatThenKena')).toBeUndefined();
  });

  it('needs a swing of five average bets', () => {
    const lead = [...repeat(4, 'B D D D'), 'B W D D'];
    expect(find(play(four(), ...lead, ...repeat(4, 'B L D D')), 'huatThenKena')).toBeUndefined();
    expect(find(play(four(), ...lead, ...repeat(5, 'B L D D')), 'huatThenKena')).toBeDefined();
  });
});

describe('Ownself Bank Ownself Lose', () => {
  it('counts only what was lost while banking', () => {
    const s = play(four(), ...repeat(3, 'B W W D'), 'L B D D');
    expect(summary(s, 'ownselfBank')).toBe('Wei: Lost $30 in 3 rounds as banker');
  });

  it('needs three rounds as banker', () => {
    expect(find(play(four(), 'B W W W', 'B W W W'), 'ownselfBank')).toBeUndefined();
  });

  it('needs a loss of three average bets, and is not for a banker who won', () => {
    expect(find(play(four(), 'B W D D', 'B W D D', 'B D D D'), 'ownselfBank')).toBeUndefined();
    expect(find(play(four(), ...repeat(5, 'B L L L')), 'ownselfBank')).toBeUndefined();
  });
});

describe('Sian Streak and Steamboat', () => {
  it('go to the longest runs of lost and won rounds', () => {
    const s = play(five(), ...repeat(4, 'B L W L D'), 'B L W W D');
    expect(summary(s, 'sianStreak')).toBe('Jia: Lost 5 rounds in a row');
    expect(summary(s, 'steamboat')).toBe('Marcus: Won 5 rounds in a row');
  });

  it('need four in a row, and a draw breaks the run', () => {
    const s = play(four(), ...repeat(3, 'B L W D'), 'B D D D', ...repeat(3, 'B L W D'));
    expect(find(s, 'sianStreak')).toBeUndefined();
    expect(find(s, 'steamboat')).toBeUndefined();
  });

  it('carry on through a break, and count rounds as banker', () => {
    const s = play(four(), 'B L D D', 'B L D D', 'B - D D', 'D B W D', 'B L D D');
    expect(summary(s, 'sianStreak')).toBe('Jia: Lost 4 rounds in a row');
  });
});

describe('Ban Luck Magnet', () => {
  it('goes to the most wins above 1x', () => {
    const s = play(four(), 'B W2 W2 D', 'B W3 W D');
    expect(summary(s, 'banLuckMagnet')).toBe('Jia: Won 2 hands at 2x or more');
  });

  it('needs two, and losing to a special hand does not count', () => {
    expect(find(play(four(), 'B W2 L2 D', 'B W L2 D'), 'banLuckMagnet')).toBeUndefined();
  });
});

describe('Bo Jio', () => {
  it('goes to whoever first played the latest', () => {
    let s = play(four(), ...repeat(3, 'B W L D'));
    s = play(join(s, 'Priya'), 'B W L D W', 'B W L D L');
    expect(summary(s, 'boJio')).toBe('Priya: Missed the first 3 rounds');
    s = play(join(s, 'Kumar'), 'B W L D W W');
    expect(summary(s, 'boJio')).toBe('Kumar: Missed the first 5 rounds');
  });

  it('missing two rounds is not late, and turning up without playing does not count', () => {
    let s = play(four(), 'B W L D', 'B W L D');
    s = play(join(s, 'Priya'), ...repeat(3, 'B W L D W'));
    expect(find(join(s, 'Kumar'), 'boJio')).toBeUndefined();
  });
});

describe('Kiasu Runner', () => {
  it('goes to the most draws', () => {
    const s = play(four(), ...repeat(3, 'B D D W'), 'B D L W');
    expect(summary(s, 'kiasuRunner')).toBe('Jia: 4 draws in 4 hands');
  });

  it('needs three', () => {
    expect(find(play(four(), 'B D L W', 'B D L W'), 'kiasuRunner')).toBeUndefined();
  });
});

describe('Bust Lightyear', () => {
  it('goes to the most hands lost, not the most money', () => {
    const s = play(four(), ...repeat(3, 'B L W D'), 'B W L@100 D', ...repeat(2, 'B L D W'));
    expect(summary(s, 'bustLightyear')).toBe('Jia: Lost 5 of 6 hands');
  });

  it('needs five', () => {
    expect(find(play(four(), ...repeat(4, 'B L W D')), 'bustLightyear')).toBeUndefined();
  });
});

describe('Kopi Money Only', () => {
  const quiet = repeat(4, 'B D W L');

  it('goes to the smallest win under $2', () => {
    expect(summary(play(four(), ...quiet, 'B W@1.99 W L'), 'kopiMoney')).toBe('Jia: Up just $1.99 after 5 rounds');
  });

  it('is not for $2 or more, or for a short night', () => {
    expect(find(play(four(), ...quiet, 'B W@2 W L'), 'kopiMoney')).toBeUndefined();
    expect(find(play(four(), 'B W@1.50 W L'), 'kopiMoney')).toBeUndefined();
  });

  it('is not for the biggest winner, however small the win', () => {
    const s = play(four(), ...repeat(4, 'B D D D'), 'B W@1.50 D D');
    expect(find(s, 'caiShen')?.playerId).toBe('Jia');
    expect(find(s, 'kopiMoney')).toBeUndefined();
  });
});

describe('Switzerland', () => {
  it('goes to whoever ended closest to $0, either side', () => {
    const s = play(five(), ...repeat(4, 'B W L D D'), 'B W L L@2 W@10');
    expect(summary(s, 'switzerland')).toBe('Siti: Sitting at -$2 after 5 rounds');
  });

  it('needs five rounds, and to end within one average bet of $0', () => {
    expect(find(play(four(), ...repeat(4, 'B W L D')), 'switzerland')).toBeUndefined();
    const nobodyClose = play(four(), 'B W2 L2 W3', ...repeat(4, 'B W L W'));
    expect(find(nobodyClose, 'switzerland')).toBeUndefined();
  });

  it('is not given on top of Kopi Money Only, which is the same joke', () => {
    const s = play(five(), ...repeat(4, 'B D W L W'), 'B W@1.50 W L W');
    expect(find(s, 'kopiMoney')?.playerId).toBe('Jia');
    expect(find(s, 'switzerland')).toBeUndefined();
  });
});

describe('Biggest Single Huat', () => {
  it('goes to the best single round, as a player or as banker', () => {
    expect(summary(play(four(), 'B W L D', 'B W@50 L D'), 'singleHuat')).toBe('Jia: Won $50 in round 2');
    expect(summary(play(four(), 'B W L D', 'B L L L2'), 'singleHuat')).toBe('Wei: Won $20 in round 2 as banker');
  });

  it('needs three average bets', () => {
    expect(summary(play(four(), 'B L L L'), 'singleHuat')).toBe('Wei: Won $15 in round 1 as banker');
    expect(find(play(four(), 'B W2 L D', 'B L L W'), 'singleHuat')).toBeUndefined();
  });

  it('is not given on top of Jackpot Ah Pek', () => {
    const s = play(four(), 'B W7 L D');
    expect(find(s, 'jackpotAhPek')?.playerId).toBe('Jia');
    expect(find(s, 'singleHuat')).toBeUndefined();
  });
});

describe('Ikan Bilis and Ah Huat Whale', () => {
  it('go to the smallest and biggest average bets', () => {
    const s = play(four(), ...repeat(4, 'B W@1 L@5 D@20'), 'B W@2 L@5 D@20');
    expect(summary(s, 'ikanBilis')).toBe('Jia: Bet $1.20 a hand on average');
    expect(summary(s, 'ahHuatWhale')).toBe('Siti: Bet $20 a hand on average');
  });

  it('are not given when everyone bets about the same', () => {
    for (const line of ['B W L D', 'B W@4 L@5 D@6']) {
      const s = play(four(), ...repeat(6, line));
      expect(find(s, 'ikanBilis')).toBeUndefined();
      expect(find(s, 'ahHuatWhale')).toBeUndefined();
    }
  });

  it('need five hands, so one wild bet is not an average', () => {
    const s = play(four(), ...repeat(4, 'B W@1 L@5 D@20'));
    expect(find(s, 'ikanBilis')).toBeUndefined();
    expect(find(s, 'ahHuatWhale')).toBeUndefined();
  });

  it('see equal averages as a tie, even from a different number of hands', () => {
    // Jia: $10 over 6 hands. Marcus: $15 over 9 hands. Both are $1.666...
    const s = play(
      five(),
      ...repeat(4, 'B W@1 L@1 D@30 W@30'),
      ...repeat(2, 'B W@3 L@1 D@30 W@30'),
      ...repeat(2, 'B - L@1 D@30 W@30'),
      'B - L@7 D@30 W@30',
    );
    expect(find(s, 'ikanBilis')?.reason).toMatch(/^Bet \$1\.67 a hand on average, tied with (Jia|Marcus)$/);
  });
});

describe('Banker Hot Seat', () => {
  it('goes to whoever held the bank the most', () => {
    const s = play(four(), ...repeat(5, 'B W L D'), 'W B L D');
    expect(summary(s, 'bankerHotSeat')).toBe('Wei: Banker for 5 of 6 rounds');
  });

  it('means nothing if only one person ever banked', () => {
    expect(find(play(four(), ...repeat(8, 'B W L D')), 'bankerHotSeat')).toBeUndefined();
  });

  it('needs five rounds, and clearly more than an even share', () => {
    expect(find(play(four(), ...repeat(4, 'B W L D'), 'W B L D'), 'bankerHotSeat')).toBeUndefined();
    const turns = ['B W L D', 'W B L D', 'W L B D', 'W L D B'].flatMap((line) => repeat(5, line));
    expect(find(play(four(), ...turns, 'B W L D'), 'bankerHotSeat')).toBeUndefined();
  });
});

describe('ties', () => {
  it('go to whoever has no award yet', () => {
    // Jia and Siti both draw three times, and Siti is worse off, but Siti is already the Walking ATM.
    const s = play(five(), ...repeat(3, 'B D W D L'), 'B W W L@100 L');
    expect(find(s, 'walkingAtm')?.playerId).toBe('Siti');
    expect(summary(s, 'kiasuRunner')).toBe('Jia: 3 draws in 4 hands, tied with Siti');
  });

  it('then to whoever has less money', () => {
    const s = play(five(), ...repeat(3, 'B D D W L'), 'B W L W L');
    expect(summary(s, 'kiasuRunner')).toBe('Marcus: 3 draws in 4 hands, tied with Jia');
  });

  it('then by seating order, and the reason says who else', () => {
    const s = play(five(), 'B W W L L');
    expect(summary(s, 'caiShen')).toBe('Jia: Up $5 after 1 round, tied with Marcus');
    expect(summary(s, 'walkingAtm')).toBe('Siti: Down $5 after 1 round, tied with Priya');
    expect(summary(play(five(), 'B W W W L'), 'caiShen')).toBe('Jia: Up $5 after 1 round, tied with 2 others');
  });

  it('are skipped when more than half the table shares them', () => {
    expect(find(play(four(), ...repeat(3, 'B D D W')), 'kiasuRunner')).toBeDefined();
    expect(find(play(five(), ...repeat(3, 'B D D D W')), 'kiasuRunner')).toBeUndefined();
  });
});

describe('sharing awards out', () => {
  /** Jia wins everything and Marcus loses everything, so between them they top almost every list. */
  const lopsided = () => play(five(), ...repeat(6, 'B W2@20 L D D'), ...repeat(3, 'B W2@20 L D W@1'));

  it('gives everyone one before anyone gets a second', () => {
    const winners = sessionAwards(lopsided(), 5).map((a) => a.playerId);
    expect(new Set(winners)).toEqual(new Set(['Wei', 'Jia', 'Marcus', 'Siti', 'Priya']));
  });

  it('then doubles up rather than leaving gaps', () => {
    const awards = sessionAwards(lopsided());
    expect(awards).toHaveLength(6);
    expect(new Set(awards.map((a) => a.playerId)).size).toBe(5);
  });

  it('nobody gets more than two, even if that means fewer awards', () => {
    const s = play(four(), ...repeat(2, 'B W L W'), 'B D L D', ...repeat(2, 'B W L W'));
    expect(find(s, 'bustLightyear')?.playerId).toBe('Marcus');
    expect(sessionAwards(s).map((a) => [a.id, a.playerId])).toEqual([
      ['caiShen', 'Jia'],
      ['walkingAtm', 'Marcus'],
      ['ownselfBank', 'Wei'],
      ['sianStreak', 'Marcus'],
    ]);
  });

  it('two people share six between them', () => {
    const s = play(table('Wei', 'Jia'), ...repeat(3, 'B W2'), ...repeat(3, 'B W'), ...repeat(2, 'L B'));
    const winners = sessionAwards(s).map((a) => a.playerId);
    expect(winners.filter((id) => id === 'Wei').length).toBeLessThanOrEqual(3);
    expect(winners.filter((id) => id === 'Jia')).toHaveLength(3);
  });

  it('a big story is told even if it belongs to the biggest winner', () => {
    const comeback = play(five(), ...repeat(5, 'B L W D L'), ...repeat(12, 'B W L D D'));
    expect(sessionAwards(comeback, 3).map((a) => [a.id, a.playerId])).toEqual([
      ['caiShen', 'Jia'],
      ['walkingAtm', 'Marcus'],
      ['longkangToLambo', 'Jia'],
    ]);
  });

  it('a 7x win is a big story, a 3x win waits its turn', () => {
    const third = (line: string) => sessionAwards(play(five(), ...repeat(3, line)), 3)[2];
    expect(third('B W7 L D W@1')).toMatchObject({ id: 'jackpotAhPek', playerId: 'Jia' });
    expect(third('B W3 L D W@1')).toMatchObject({ id: 'kiasuRunner', playerId: 'Siti' });
  });

  it('shows six at most unless asked otherwise', () => {
    const s = lopsided();
    expect(sessionAwards(s)).toHaveLength(6);
    expect(sessionAwards(s, Infinity).length).toBeGreaterThan(6);
    expect(sessionAwards(s, 2).map((a) => a.id)).toEqual(['caiShen', 'walkingAtm']);
    expect(sessionAwards(s, 0)).toEqual([]);
  });
});

describe('who counts', () => {
  it('the open round counts from its first result, like the totals', () => {
    const s = play(four(), 'B W L D', 'B W2 ? ?');
    expect(s.rounds).toHaveLength(1);
    expect(summary(s, 'caiShen')).toBe('Jia: Up $15 after 2 rounds');
    expect(summary(s, 'walkingAtm')).toBe('Wei: Down $10 after 2 rounds');
  });

  it('someone who sat out all night gets nothing, though they ended on exactly $0', () => {
    const s = play(five(), ...repeat(6, 'B W L W2 -'));
    expect(sessionAwards(s, Infinity).map((a) => a.playerId)).not.toContain('Priya');
  });

  it('sitting out some rounds only leaves those rounds out', () => {
    const s = play(four(), 'B W L D', 'B - L D', 'B W L D');
    expect(summary(s, 'caiShen')).toBe('Jia: Up $10 after 2 rounds');
  });

  it('a corrected round changes the awards', () => {
    const s = play(four(), 'B W L D');
    const fixed = apply(s, {
      type: 'setResults',
      roundId: '1',
      results: [{ playerId: 'Jia', outcome: 'lost', times: 1 }],
    });
    expect(find(fixed, 'caiShen')?.playerId).toBe('Wei');
  });
});

describe('whatever happens at the table', () => {
  const NAMES = ['Wei', 'Jia', 'Marcus', 'Siti', 'Priya', 'Kumar'];
  const mark = fc.oneof(
    { weight: 6, arbitrary: fc.constantFrom('W', 'L', 'D', 'W2', 'L2', 'W3', 'L3', 'W7') },
    {
      weight: 2,
      arbitrary: fc.tuple(fc.constantFrom('W', 'L', 'D'), fc.integer({ min: 1, max: 50 })).map((m) => m.join('@')),
    },
    { weight: 1, arbitrary: fc.constant('-') },
  );
  const line = fc
    .record({ banker: fc.nat({ max: NAMES.length - 1 }), marks: fc.tuple(...NAMES.map(() => mark)) })
    .map(({ banker, marks }) => marks.map((m, i) => (i === banker ? 'B' : m)))
    .filter((marks) => marks.some((m) => m !== 'B' && m !== '-'));
  /** Half the nights stop with someone still to tap. */
  const night = fc.record({ lines: fc.array(line, { maxLength: 30 }), unfinished: fc.boolean() }).map((n) => {
    const lines = n.lines.map((marks) => marks.join(' '));
    const partial = NAMES.map((_, i) => ['B', 'W', '?'][i] ?? '-').join(' ');
    return play(table(...NAMES), ...lines, ...(n.unfinished ? [partial] : []));
  });

  const played = (s: Session): Set<string> => {
    const rounds = s.rounds.map((r) => r.round);
    if (s.open.entries.length > 0) rounds.push({ bankerId: s.bankerId!, entries: s.open.entries });
    return new Set(rounds.flatMap((r) => [r.bankerId, ...r.entries.map((e) => e.playerId)]));
  };

  it('never shows more than the limit, or the same award twice', () => {
    fc.assert(
      fc.property(night, fc.nat({ max: 20 }), (s, limit) => {
        const ids = sessionAwards(s, limit).map((a) => a.id);
        expect(ids.length).toBeLessThanOrEqual(limit);
        expect(new Set(ids).size).toBe(ids.length);
      }),
    );
  });

  it('never gives one person more than two of six, or three if only two played', () => {
    fc.assert(
      fc.property(night, (s) => {
        const winners = sessionAwards(s).map((a) => a.playerId);
        const most = played(s).size === 2 ? 3 : 2;
        for (const id of winners) expect(winners.filter((w) => w === id).length).toBeLessThanOrEqual(most);
      }),
    );
  });

  it('only names people who played, with a proper reason', () => {
    fc.assert(
      fc.property(night, (s) => {
        const people = played(s);
        for (const award of sessionAwards(s, Infinity)) {
          expect(people).toContain(award.playerId);
          expect(award.reason).toMatch(/\d/);
          expect(award.reason).not.toMatch(/NaN|Infinity|undefined/);
          expect(award.title + award.reason).not.toMatch(/\p{Extended_Pictographic}/u);
        }
      }),
    );
  });

  it('gives every phone the same awards, and leaves the session alone', () => {
    fc.assert(
      fc.property(night, (s) => {
        const sent = JSON.stringify(s);
        const awards = sessionAwards(s);
        expect(sessionAwards(s)).toEqual(awards);
        expect(sessionAwards(JSON.parse(sent) as Session)).toEqual(awards);
        expect(JSON.stringify(s)).toBe(sent);
      }),
    );
  });

  it('the biggest winner and loser are there whenever anyone is up or down', () => {
    fc.assert(
      fc.property(night, (s) => {
        const balances = sessionBalances(s);
        const [first, second] = sessionAwards(s);
        if ([...balances.values()].every((b) => b === 0)) {
          expect([first?.id, second?.id]).not.toContain('caiShen');
          expect([first?.id, second?.id]).not.toContain('walkingAtm');
          return;
        }
        expect([first?.id, second?.id]).toEqual(['caiShen', 'walkingAtm']);
        expect(balances.get(first!.playerId)).toBe(Math.max(...balances.values()));
        expect(balances.get(second!.playerId)).toBe(Math.min(...balances.values()));
      }),
    );
  });
});
