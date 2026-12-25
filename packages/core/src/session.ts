/**
 * A game session: who is playing, the house rules, and every round so far.
 *
 * There is always one open round. Results land in it as people tap, and it closes by
 * itself once everyone playing has one. Totals include the open round, so they move the
 * moment someone taps.
 *
 * All changes go through `applyAction`, a pure function (state + action → new state).
 * The single-phone app runs it locally and the room server runs the exact same
 * function, which is what keeps every phone in a room in agreement.
 */
import type { Cents } from './money.js';
import { balancesFromTransfers, type PlayerId, type Transfer } from './ledger.js';
import { roundTransfers, type Outcome, type Round, type RoundEntry } from './round.js';
import { DEFAULT_RULES, payouts, validateRules, type HouseRules } from './rules.js';

export const MAX_PLAYERS = 12;
export const MAX_NAME_LENGTH = 16;

export interface Player {
  id: PlayerId;
  name: string;
  /** Mascot id, e.g. "kitty". The app decides how to draw it. */
  mascot: string;
  /** Current bet. Sticky: carries over to the next round until changed. */
  bet: Cents;
  /** Taking a break. Left out of new rounds and skipped when the bank passes. */
  sittingOut: boolean;
}

export interface SessionSettings {
  /** Pass the bank to the next player after this many rounds. null = only manually. */
  autoRotateEvery: number | null;
}

export interface RecordedRound {
  id: string;
  /** 1-based, in the order rounds were played. */
  number: number;
  playedAt: number;
  editedAt: number | null;
  /** Players who think this round is wrong. Cleared when it's edited or checked. */
  flaggedBy: PlayerId[];
  round: Round;
}

/** The round being played now. */
export interface OpenRound {
  /** Becomes the recorded round's id, so a tap that arrives late still finds its round. */
  id: string;
  entries: RoundEntry[];
  /** People who sat down after results started coming in. Nobody waits for them. */
  joinedLate: PlayerId[];
}

/** One person's result, as tapped. */
export interface ResultInput {
  playerId: PlayerId;
  outcome: Outcome;
  times: number;
  /** Only for correcting a past round; the open round uses the bet on the table. */
  bet?: Cents;
}

export interface Session {
  version: 2;
  createdAt: number;
  /** In seating order; the bank passes in this order. */
  players: Player[];
  bankerId: PlayerId | null;
  /** How many rounds had been played when the current banker took the bank. */
  bankerSinceRound: number;
  rules: HouseRules;
  settings: SessionSettings;
  open: OpenRound;
  rounds: RecordedRound[];
}

export type SessionAction =
  | { type: 'addPlayer'; id: PlayerId; name: string; mascot: string; bet?: Cents }
  | { type: 'updatePlayer'; id: PlayerId; name?: string; mascot?: string }
  | { type: 'removePlayer'; id: PlayerId }
  /** Go, at any moment. Never refused, and never leaves the others stuck. */
  | { type: 'leave'; playerId: PlayerId }
  | { type: 'setBet'; playerId: PlayerId; bet: Cents }
  | { type: 'setSittingOut'; playerId: PlayerId; sittingOut: boolean }
  | { type: 'setRules'; rules: HouseRules }
  | { type: 'setSettings'; settings: SessionSettings }
  | { type: 'setBanker'; playerId: PlayerId }
  | { type: 'passBank' }
  /** Works on the open round and, to correct it, on a past one. */
  | {
      type: 'setResults';
      roundId: string;
      results: ResultInput[];
      /** Leave alone anyone who already has a result ("everyone else lost"). */
      onlyMissing?: boolean;
    }
  /** Take a tap back or, for a past round, say that this person wasn't playing. */
  | { type: 'clearResult'; roundId: string; playerId: PlayerId }
  | { type: 'deleteRound'; id: string }
  | { type: 'flagRound'; id: string; playerId: PlayerId; flagged: boolean }
  | { type: 'clearFlags'; id: string };

/** Thrown when an action isn't allowed. The message is safe to show to people. */
export class SessionError extends Error {
  override name = 'SessionError';
}

export function createSession(
  at: number,
  rules: HouseRules = DEFAULT_RULES,
  settings: SessionSettings = { autoRotateEvery: null },
): Session {
  return {
    version: 2,
    createdAt: at,
    players: [],
    bankerId: null,
    bankerSinceRound: 0,
    rules,
    settings,
    open: { id: '1', entries: [], joinedLate: [] },
    rounds: [],
  };
}

export function applyAction(session: Session, action: SessionAction, now: number): Session {
  return replaceAbsentBanker(change(session, action, now));
}

function change(session: Session, action: SessionAction, now: number): Session {
  switch (action.type) {
    case 'addPlayer': {
      if (session.players.length >= MAX_PLAYERS) fail(`A table can have at most ${MAX_PLAYERS} players`);
      if (findPlayer(session, action.id)) fail('That player is already at the table');
      const name = checkName(session, action.name, null);
      const player: Player = {
        id: action.id,
        name,
        mascot: action.mascot,
        bet: action.bet ?? defaultBet(session.rules),
        sittingOut: false,
      };
      checkBet(session.rules, player.bet);
      return {
        ...session,
        players: [...session.players, player],
        open: arriveLate(session.open, player.id),
        bankerId: session.bankerId ?? player.id,
        bankerSinceRound: session.bankerId ? session.bankerSinceRound : session.rounds.length,
      };
    }

    case 'updatePlayer': {
      const player = requirePlayer(session, action.id);
      const updated: Player = {
        ...player,
        ...(action.name !== undefined && { name: checkName(session, action.name, player.id) }),
        ...(action.mascot !== undefined && { mascot: action.mascot }),
      };
      return replacePlayer(session, updated);
    }

    case 'removePlayer': {
      const player = requirePlayer(session, action.id);
      notMidRound(session);
      if (session.rounds.some((r) => playedIn(r.round, player.id))) {
        fail(`${player.name} has played a round, so they can't be removed`);
      }
      const players = session.players.filter((p) => p.id !== player.id);
      if (session.bankerId !== player.id) return { ...session, players };
      return giveBank({ ...session, players }, nextInSeat(session.players, player.id) ?? null);
    }

    case 'leave': {
      const player = requirePlayer(session, action.playerId);
      const { open, bankerId } = session;
      const inThisRound = isMidRound(session) && playedIn({ bankerId: bankerId!, entries: open.entries }, player.id);
      if (inThisRound || session.rounds.some((r) => playedIn(r.round, player.id))) {
        // Their results are part of everyone's totals, so they keep their seat and can come back to it.
        if (player.sittingOut) return session;
        return closeIfComplete(replacePlayer(session, { ...player, sittingOut: true }), now);
      }
      if (!isMidRound(session)) return change(session, { type: 'removePlayer', id: player.id }, now);
      const joinedLate = open.joinedLate.filter((id) => id !== player.id);
      const players = session.players.filter((p) => p.id !== player.id);
      return closeIfComplete({ ...session, players, open: { ...open, joinedLate } }, now);
    }

    case 'setBet': {
      const player = requirePlayer(session, action.playerId);
      checkBet(session.rules, action.bet);
      return replacePlayer(session, { ...player, bet: action.bet });
    }

    case 'setSittingOut': {
      const player = requirePlayer(session, action.playerId);
      if (player.sittingOut === action.sittingOut) return session;
      if (action.sittingOut && session.bankerId === player.id) fail('Pass the bank before sitting out');
      const next = replacePlayer(session, { ...player, sittingOut: action.sittingOut });
      // The round may have been waiting only for them.
      if (action.sittingOut) return closeIfComplete(next, now);
      return { ...next, open: arriveLate(next.open, player.id) };
    }

    case 'setRules': {
      const problems = validateRules(action.rules);
      if (problems.length > 0) fail(problems.join('; '));
      return {
        ...session,
        rules: action.rules,
        players: session.players.map((p) => ({ ...p, bet: clampBet(action.rules, p.bet) })),
      };
    }

    case 'setSettings': {
      const every = action.settings.autoRotateEvery;
      if (every !== null && (!Number.isInteger(every) || every < 1 || every > 100)) {
        fail('Auto-rotate must be every 1 to 100 rounds');
      }
      return { ...session, settings: action.settings };
    }

    case 'setBanker': {
      requirePlayer(session, action.playerId);
      if (session.bankerId === action.playerId) return session;
      notMidRound(session);
      return giveBank(session, action.playerId);
    }

    case 'passBank': {
      if (!session.bankerId || session.players.length < 2) fail('Need at least 2 players to pass the bank');
      notMidRound(session);
      return giveBank(session, nextInSeat(session.players, session.bankerId) ?? null);
    }

    case 'setResults': {
      if (!session.bankerId) fail('Pick a banker first');
      if (action.results.length === 0) fail('No results to save');
      const { open } = session;
      const recorded = session.rounds.find((r) => r.id === action.roundId);
      if (recorded) {
        const entries = mergeResults(session, recorded.round, action.results, action.onlyMissing);
        // The same tap sent twice (bad signal) isn't an edit.
        if (sameEntries(entries, recorded.round.entries)) return session;
        return editRound(session, recorded, entries, now);
      }
      if (action.roundId !== open.id) fail('That round no longer exists');
      if (action.results.some((r) => r.bet !== undefined)) fail('Change the bet before results come in');
      const round: Round = { bankerId: session.bankerId, entries: open.entries };
      const entries = mergeResults(session, round, action.results, action.onlyMissing);
      if (sameEntries(entries, open.entries)) return session;
      return closeIfComplete({ ...session, open: { ...open, entries } }, now);
    }

    case 'clearResult': {
      const { open } = session;
      const recorded = session.rounds.find((r) => r.id === action.roundId);
      const without = (entries: RoundEntry[]) => entries.filter((e) => e.playerId !== action.playerId);
      if (recorded) {
        const entries = without(recorded.round.entries);
        if (entries.length === recorded.round.entries.length) return session;
        if (entries.length === 0) fail('Nobody else played this round. Delete it instead.');
        return editRound(session, recorded, entries, now);
      }
      if (action.roundId !== open.id) fail('That round no longer exists');
      const cleared = open.entries.find((e) => e.playerId === action.playerId);
      if (!cleared) return session;
      const entries = without(open.entries);
      // With no results left the round hasn't started, so nobody is late for it.
      const next = { ...session, open: { ...open, entries, joinedLate: entries.length === 0 ? [] : open.joinedLate } };
      // Back to the bet this round was played with, in case they'd already picked the next one.
      return replacePlayer(next, { ...requirePlayer(session, cleared.playerId), bet: cleared.bet });
    }

    case 'deleteRound': {
      if (!session.rounds.some((r) => r.id === action.id)) fail('That round no longer exists');
      const rounds = session.rounds.filter((r) => r.id !== action.id).map((r, i) => ({ ...r, number: i + 1 }));
      return {
        ...session,
        rounds,
        bankerSinceRound: Math.min(session.bankerSinceRound, rounds.length),
      };
    }

    case 'flagRound': {
      requirePlayer(session, action.playerId);
      const { playerId, flagged } = action;
      return updateRound(session, action.id, (r) => {
        const others = r.flaggedBy.filter((id) => id !== playerId);
        return { ...r, flaggedBy: flagged ? [...others, playerId] : others };
      });
    }

    case 'clearFlags':
      return updateRound(session, action.id, (r) => ({ ...r, flaggedBy: [] }));
  }
}

// ---------------------------------------------------------------------------
// Reading a session

/** Net balance for every player at the table (players with no rounds show 0). */
export function sessionBalances(session: Session): Map<PlayerId, Cents> {
  return balancesFromTransfers(
    sessionTransfers(session),
    session.players.map((p) => p.id),
  );
}

export function sessionTransfers(session: Session): Transfer[] {
  const past = session.rounds.flatMap((r) => roundTransfers(r.round));
  if (!session.bankerId) return past;
  return [...past, ...roundTransfers({ bankerId: session.bankerId, entries: session.open.entries })];
}

/** Has anyone won or lost anything yet? */
export function hasResults(session: Session): boolean {
  return session.rounds.length > 0 || session.open.entries.length > 0;
}

/** Results are coming in, and at least one person is still to go. */
export function isMidRound(session: Session): boolean {
  return session.open.entries.length > 0;
}

/** Everyone the open round is waiting for. */
export function waitingFor(session: Session): Player[] {
  const done = new Set([...session.open.entries.map((e) => e.playerId), ...session.open.joinedLate]);
  return session.players.filter((p) => p.id !== session.bankerId && !p.sittingOut && !done.has(p.id));
}

export function findPlayer(session: Session, id: PlayerId): Player | undefined {
  return session.players.find((p) => p.id === id);
}

/** Who the bank goes to if the banker leaves, or null if there's nobody still playing to take it. */
export function nextBanker(session: Session): Player | null {
  const id = session.bankerId && nextInSeat(session.players, session.bankerId);
  const next = id ? findPlayer(session, id) : undefined;
  return next && !next.sittingOut ? next : null;
}

/** Who gets the bank next: seating order, skipping anyone sitting out. */
export function nextInSeat(players: Player[], currentId: PlayerId): PlayerId | undefined {
  const index = players.findIndex((p) => p.id === currentId);
  if (index === -1) return players[0]?.id;
  const others = [...players.slice(index + 1), ...players.slice(0, index)];
  return (others.find((p) => !p.sittingOut) ?? others[0])?.id;
}

/** A sensible starting bet: the house minimum, or $1 if the minimum is 0. */
export function defaultBet(rules: HouseRules): Cents {
  return rules.minBet > 0 ? rules.minBet : 100;
}

// ---------------------------------------------------------------------------
// Helpers

function fail(message: string): never {
  throw new SessionError(message);
}

function requirePlayer(session: Session, id: PlayerId): Player {
  return findPlayer(session, id) ?? fail('That player is not at the table');
}

function replacePlayer(session: Session, player: Player): Session {
  return { ...session, players: session.players.map((p) => (p.id === player.id ? player : p)) };
}

function notMidRound(session: Session): void {
  if (isMidRound(session)) fail('Finish this round first');
}

function arriveLate(open: OpenRound, id: PlayerId): OpenRound {
  if (open.entries.length === 0 || open.entries.some((e) => e.playerId === id)) return open;
  return { ...open, joinedLate: [...open.joinedLate, id] };
}

/** Add or replace results in a round, keeping everyone in seating order. */
function mergeResults(session: Session, round: Round, results: ResultInput[], onlyMissing = false): RoundEntry[] {
  const entries = new Map(round.entries.map((e) => [e.playerId, e]));
  const allowed = new Set([1, ...payouts(session.rules).map((p) => p.times)]);
  for (const { playerId, outcome, times, bet } of results) {
    const player = requirePlayer(session, playerId);
    if (playerId === round.bankerId) fail("The banker's result comes from everyone else's");
    const before = entries.get(playerId);
    if (before && onlyMissing) continue;
    // A past round may have used a payout that has since been changed.
    if (!allowed.has(times) && times !== before?.times) fail(`This table doesn't pay ${times}x`);
    if (bet !== undefined && (!Number.isSafeInteger(bet) || bet <= 0)) fail('Bet must be more than $0');
    entries.set(playerId, {
      playerId,
      bet: bet ?? before?.bet ?? player.bet,
      outcome,
      times: outcome === 'draw' ? 1 : times,
    });
  }
  return session.players.flatMap((p) => entries.get(p.id) ?? []);
}

function sameEntries(a: RoundEntry[], b: RoundEntry[]): boolean {
  return (
    a.length === b.length &&
    a.every((x) => {
      const y = b.find((e) => e.playerId === x.playerId);
      return y && x.bet === y.bet && x.outcome === y.outcome && x.times === y.times;
    })
  );
}

/** Everyone's in: file the round and open the next one. */
function closeIfComplete(session: Session, now: number): Session {
  const { open, bankerId, rounds } = session;
  if (!bankerId || !isMidRound(session) || waitingFor(session).length > 0) return session;
  const recorded: RecordedRound = {
    id: open.id,
    number: rounds.length + 1,
    playedAt: now,
    editedAt: null,
    flaggedBy: [],
    round: { bankerId, entries: open.entries },
  };
  const next: Session = {
    ...session,
    rounds: [...rounds, recorded],
    open: { id: String(Number(open.id) + 1), entries: [], joinedLate: [] },
  };
  const every = next.settings.autoRotateEvery;
  const due = every !== null && next.rounds.length - next.bankerSinceRound >= every;
  return due && nextBanker(next) ? change(next, { type: 'passBank' }, now) : next;
}

/** A banker who left keeps the bank until the round is over. Then it goes to someone who's still playing. */
function replaceAbsentBanker(session: Session): Session {
  const banker = session.bankerId ? findPlayer(session, session.bankerId) : undefined;
  if (!banker?.sittingOut || isMidRound(session)) return session;
  const next = nextBanker(session);
  return next ? giveBank(session, next.id) : session;
}

/** The banker stays whoever it was when the round was played. */
function editRound(session: Session, recorded: RecordedRound, entries: RoundEntry[], now: number): Session {
  const round: Round = { ...recorded.round, entries };
  return updateRound(session, recorded.id, (r) => ({ ...r, round, editedAt: now, flaggedBy: [] }));
}

function giveBank(session: Session, bankerId: PlayerId | null): Session {
  return {
    ...session,
    bankerId,
    bankerSinceRound: session.rounds.length,
    // Whoever holds the bank is playing.
    players: session.players.map((p) => (p.id === bankerId ? { ...p, sittingOut: false } : p)),
  };
}

function updateRound(session: Session, id: string, change: (r: RecordedRound) => RecordedRound): Session {
  if (!session.rounds.some((r) => r.id === id)) fail('That round no longer exists');
  return { ...session, rounds: session.rounds.map((r) => (r.id === id ? change(r) : r)) };
}

function checkName(session: Session, raw: string, selfId: PlayerId | null): string {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length === 0) fail('Name cannot be empty');
  if (name.length > MAX_NAME_LENGTH) fail(`Name can be at most ${MAX_NAME_LENGTH} characters`);
  const clash = session.players.find((p) => p.id !== selfId && p.name.toLowerCase() === name.toLowerCase());
  if (clash) fail(`Someone is already called ${clash.name}`);
  return name;
}

function checkBet(rules: HouseRules, bet: Cents): void {
  if (!Number.isSafeInteger(bet) || bet <= 0) fail('Bet must be more than $0');
  if (bet < rules.minBet) fail('Bet is below the table minimum');
  if (rules.maxBet !== null && bet > rules.maxBet) fail('Bet is above the table maximum');
}

function clampBet(rules: HouseRules, bet: Cents): Cents {
  const atLeast = Math.max(bet, rules.minBet, 1);
  return rules.maxBet === null ? atLeast : Math.min(atLeast, rules.maxBet);
}

function playedIn(round: Round, id: PlayerId): boolean {
  return round.bankerId === id || round.entries.some((e) => e.playerId === id);
}
