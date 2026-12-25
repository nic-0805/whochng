/**
 * Property-based tests: instead of hand-picked examples, fast-check generates
 * thousands of random nights and checks that the core promises always hold.
 */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  SessionError,
  applyAction,
  balancesFromTransfers,
  createSession,
  sessionBalances,
  settle,
  sumBalances,
  waitingFor,
  type Outcome,
  type Session,
  type SessionAction,
} from '../src/index.js';

const PLAYERS = ['ah-beng', 'jiahui', 'marcus', 'priya', 'siti', 'wei'];
const player = fc.constantFrom(...PLAYERS);
const outcome = fc.constantFrom<Outcome>('won', 'lost', 'draw');
const times = fc.constantFrom(1, 1, 1, 2, 3, 7);

/** What people do at a table. The round is filled in when the action is applied. */
type Step = SessionAction | { tap: string; outcome: Outcome; times: number; late: boolean } | { everyoneElse: Outcome };

const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 8, arbitrary: fc.record({ tap: player, outcome, times, late: fc.boolean() }) },
  { weight: 2, arbitrary: fc.record({ everyoneElse: outcome }) },
  {
    weight: 2,
    arbitrary: fc.record({
      type: fc.constant('setBet' as const),
      playerId: player,
      bet: fc.integer({ min: 100, max: 100_000 }),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({ type: fc.constant('setSittingOut' as const), playerId: player, sittingOut: fc.boolean() }),
  },
  { weight: 1, arbitrary: fc.record({ type: fc.constant('leave' as const), playerId: player }) },
  { weight: 1, arbitrary: fc.constant<Step>({ type: 'passBank' }) },
  {
    weight: 1,
    arbitrary: fc.record({ type: fc.constant('deleteRound' as const), id: fc.constantFrom('1', '2', '3') }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      type: fc.constant('clearResult' as const),
      roundId: fc.constantFrom('1', '2', '3'),
      playerId: player,
    }),
  },
);

function toAction(session: Session, next: Step): SessionAction {
  if ('tap' in next) {
    const roundId = next.late ? (session.rounds.at(-1)?.id ?? session.open.id) : session.open.id;
    return { type: 'setResults', roundId, results: [{ playerId: next.tap, outcome: next.outcome, times: next.times }] };
  }
  if ('everyoneElse' in next) {
    const results = waitingFor(session).map((p) => ({ playerId: p.id, outcome: next.everyoneElse, times: 1 }));
    return { type: 'setResults', roundId: session.open.id, onlyMissing: true, results };
  }
  return next;
}

/** Play a night, checking after every step. Refused steps are fine; anything else is a bug. */
function night(steps: Step[], check: (session: Session) => void): Session {
  let session = PLAYERS.reduce(
    (s, id) => applyAction(s, { type: 'addPlayer', id, name: id, mascot: 'kitty' }, 0),
    createSession(0),
  );
  for (const next of steps) {
    try {
      session = applyAction(session, toAction(session, next), 0);
    } catch (error) {
      if (!(error instanceof SessionError)) throw error;
    }
    check(session);
  }
  return session;
}

const steps = fc.array(step, { maxLength: 80 });

describe('whatever happens at the table', () => {
  it('balances always sum to exactly zero', () => {
    fc.assert(fc.property(steps, (all) => void night(all, (s) => expect(sumBalances(sessionBalances(s))).toBe(0))));
  });

  it('a round is open only while someone is still to go', () => {
    fc.assert(
      fc.property(steps, (all) => {
        night(all, (s) => {
          if (s.open.entries.length > 0) expect(waitingFor(s).length).toBeGreaterThan(0);
          expect(s.rounds.every((r) => r.round.entries.length > 0)).toBe(true);
          expect(s.rounds.map((r) => r.id)).not.toContain(s.open.id);
        });
      }),
    );
  });

  it('between rounds, the bank is never with someone who left while others still play', () => {
    fc.assert(
      fc.property(steps, (all) => {
        night(all, (s) => {
          const banker = s.players.find((p) => p.id === s.bankerId);
          if (s.open.entries.length > 0 || s.players.every((p) => p.sittingOut)) return;
          expect(banker).toMatchObject({ sittingOut: false });
        });
      }),
    );
  });

  it('settlement uses at most n − 1 payments and clears every balance', () => {
    fc.assert(
      fc.property(steps, (all) => {
        const balances = sessionBalances(night(all, () => {}));
        const payments = settle(balances);

        const nonZero = [...balances.values()].filter((b) => b !== 0).length;
        expect(payments.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));

        const moved = balancesFromTransfers(payments);
        for (const [id, balance] of balances) expect(moved.get(id) ?? 0).toBe(balance);
        for (const p of payments) expect(Number.isSafeInteger(p.amount) && p.amount > 0).toBe(true);
      }),
    );
  });
});
