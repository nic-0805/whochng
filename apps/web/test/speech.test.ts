import { applyAction, createSession, type Session, type SessionAction } from '@whochng/core';
import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/characters';
import { AWARD_LINES, LINES, SPECIAL_LINES } from '../src/characters/lines';
import { TROPHIES } from '../src/characters/trophies';
import { occasionFor, pickLine } from '../src/lib/speech';

describe('lines', () => {
  const sets = [...Object.values(LINES).flatMap(({ win, lose }) => [win, lose]), ...Object.values(SPECIAL_LINES)];
  const all = [...sets.flat(), ...Object.values(AWARD_LINES)];

  it('everyone has enough to say, without repeating anyone', () => {
    expect(Object.keys(LINES).sort()).toEqual(CHARACTERS.map((c) => c.id).sort());
    expect(Object.keys(AWARD_LINES).sort()).toEqual(Object.keys(TROPHIES).sort());
    for (const lines of sets) expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(new Set(all).size).toBe(all.length);
  });

  it('are short enough for a bubble, and made of plain letters', () => {
    for (const line of sets.flat()) expect(line.length, line).toBeLessThanOrEqual(48);
    for (const line of Object.values(AWARD_LINES)) expect(line.length, line).toBeLessThanOrEqual(32);
    for (const line of all) expect(line).toMatch(/^[\x20-\x7e]+$/);
  });
});

describe('pickLine', () => {
  it('gives every line a turn before any comes back, and never the same one twice in a row', () => {
    const lines = ['a', 'b', 'c', 'd'];
    const said: string[] = [];
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 400; i++) said.push(pickLine(lines, said, random));
    for (let i = 0; i < 400; i += 4) expect(new Set(said.slice(i, i + 4)).size).toBe(4);
    for (let i = 1; i < 400; i++) expect(said[i]).not.toBe(said[i - 1]);
  });
});

describe('occasionFor', () => {
  const play = (session: Session, ...actions: SessionAction[]) =>
    actions.reduce((s, action) => applyAction(s, action, 0), session);
  const add = (id: string): SessionAction => ({ type: 'addPlayer', id, name: id, mascot: 'cat' });
  const result = (session: Session, playerId: string, outcome: 'won' | 'lost' | 'draw', times = 1): SessionAction => ({
    type: 'setResults',
    roundId: session.open.id,
    results: [{ playerId, outcome, times }],
  });
  const table = play(createSession(0), add('wei'), add('ali'), add('bob'), { type: 'setBanker', playerId: 'wei' });

  it('is about your own result, once', () => {
    const won = play(table, result(table, 'ali', 'won'));
    expect(occasionFor(table, won, 'ali')).toBe('win');
    expect(occasionFor(table, won, 'bob')).toBeNull();
    const over = play(won, result(won, 'bob', 'lost', 2));
    expect(occasionFor(won, over, 'ali')).toBeNull();
    expect(occasionFor(won, over, 'bob')).toBe('lose');
  });

  it('waits for the whole round before the banker reacts', () => {
    const won = play(table, result(table, 'ali', 'won'));
    expect(occasionFor(table, won, 'wei')).toBeNull();
    expect(occasionFor(won, play(won, result(won, 'bob', 'lost', 2)), 'wei')).toBe('win');
    expect(occasionFor(won, play(won, result(won, 'bob', 'lost')), 'wei')).toBeNull();
  });

  it('knows a jackpot from an ordinary win, and has nothing to say about a draw', () => {
    expect(occasionFor(table, play(table, result(table, 'ali', 'won', 7)), 'ali')).toBe('jackpot');
    expect(occasionFor(table, play(table, result(table, 'ali', 'won', 3)), 'ali')).toBe('win');
    expect(occasionFor(table, play(table, result(table, 'ali', 'lost', 7)), 'ali')).toBe('lose');
    expect(occasionFor(table, play(table, result(table, 'ali', 'draw')), 'ali')).toBeNull();
  });

  it('notices every fourth loss in a row, as player or banker', () => {
    let session = table;
    const heard: unknown[] = [];
    for (let round = 1; round <= 9; round++) {
      const before = session;
      session = play(session, result(session, 'ali', 'lost'));
      heard.push(occasionFor(before, session, 'ali'));
      session = play(session, result(session, 'bob', 'won'));
    }
    expect(heard.map((o) => (o === 'losingStreak' ? 'X' : '-')).join('')).toBe('---X---X-');
  });

  it('greets a new banker, but not when the bank stays put', () => {
    const passed = play(table, { type: 'passBank' });
    expect(occasionFor(table, passed, 'ali')).toBe('bank');
    expect(occasionFor(table, passed, 'wei')).toBeNull();
    expect(occasionFor(passed, play(passed, result(passed, 'bob', 'won')), 'ali')).toBeNull();
  });

  it('makes no jokes when an old round is fixed or deleted', () => {
    const once = play(table, result(table, 'ali', 'won'));
    const over = play(once, result(once, 'bob', 'lost'));
    const id = over.rounds[0]!.id;
    const fixed = play(over, {
      type: 'setResults',
      roundId: id,
      results: [{ playerId: 'ali', outcome: 'lost', times: 7 }],
    });
    for (const who of ['wei', 'ali', 'bob']) {
      expect(occasionFor(over, fixed, who)).toBeNull();
      expect(occasionFor(over, play(over, { type: 'deleteRound', id }), who)).toBeNull();
    }
  });
});
