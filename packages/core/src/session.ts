/**
 * A game session: who is playing, the house rules, and every round so far.
 *
 * All changes go through `applyAction`, a pure function (state + action → new state).
 * The single-phone app runs it locally; the room server will run the exact same
 * function, which is what keeps every phone in a room in agreement.
 */
import type { Cents } from './money.js';
import { balancesFromTransfers, type PlayerId, type Transfer } from './ledger.js';
import type { Hand } from './blackjack/hands.js';
import { roundTransfers, validateRound, type BlackjackRound, type RoundEntry } from './blackjack/round.js';
import { DEFAULT_RULES, validateRules, type BlackjackRules } from './blackjack/rules.js';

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
  round: BlackjackRound;
}

export interface Session {
  version: 1;
  createdAt: number;
  /** In seating order; the bank passes in this order. */
  players: Player[];
  bankerId: PlayerId | null;
  /** How many rounds had been played when the current banker took the bank. */
  bankerSinceRound: number;
  rules: BlackjackRules;
  settings: SessionSettings;
  rounds: RecordedRound[];
}

export type SessionAction =
  | { type: 'addPlayer'; id: PlayerId; name: string; mascot: string; bet?: Cents }
  | { type: 'updatePlayer'; id: PlayerId; name?: string; mascot?: string }
  | { type: 'removePlayer'; id: PlayerId }
  | { type: 'setBet'; playerId: PlayerId; bet: Cents }
  | { type: 'setSittingOut'; playerId: PlayerId; sittingOut: boolean }
  | { type: 'setRules'; rules: BlackjackRules }
  | { type: 'setSettings'; settings: SessionSettings }
  | { type: 'setBanker'; playerId: PlayerId }
  | { type: 'passBank' }
  | { type: 'recordRound'; id: string; at: number; bankerHand: Hand; entries: RoundEntry[] }
  | { type: 'editRound'; id: string; at: number; bankerHand: Hand; entries: RoundEntry[] }
  | { type: 'deleteRound'; id: string }
  | { type: 'flagRound'; id: string; playerId: PlayerId; flagged: boolean }
  | { type: 'clearFlags'; id: string };

/** Thrown when an action isn't allowed. The message is safe to show to people. */
export class SessionError extends Error {
  override name = 'SessionError';
}

export function createSession(
  at: number,
  rules: BlackjackRules = DEFAULT_RULES,
  settings: SessionSettings = { autoRotateEvery: null },
): Session {
  return {
    version: 1,
    createdAt: at,
    players: [],
    bankerId: null,
    bankerSinceRound: 0,
    rules,
    settings,
    rounds: [],
  };
}

export function applyAction(session: Session, action: SessionAction): Session {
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
      if (session.rounds.some((r) => playedIn(r.round, player.id))) {
        fail(`${player.name} has played a round, so they can't be removed`);
      }
      const players = session.players.filter((p) => p.id !== player.id);
      if (session.bankerId !== player.id) return { ...session, players };
      return giveBank({ ...session, players }, nextInSeat(session.players, player.id) ?? null);
    }

    case 'setBet': {
      const player = requirePlayer(session, action.playerId);
      checkBet(session.rules, action.bet);
      return replacePlayer(session, { ...player, bet: action.bet });
    }

    case 'setSittingOut': {
      const player = requirePlayer(session, action.playerId);
      if (action.sittingOut && session.bankerId === player.id) fail('Pass the bank before sitting out');
      return replacePlayer(session, { ...player, sittingOut: action.sittingOut });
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
      return giveBank(session, action.playerId);
    }

    case 'passBank': {
      if (!session.bankerId || session.players.length < 2) fail('Need at least 2 players to pass the bank');
      return giveBank(session, nextInSeat(session.players, session.bankerId) ?? null);
    }

    case 'recordRound': {
      if (!session.bankerId) fail('Pick a banker first');
      if (session.rounds.some((r) => r.id === action.id)) fail('That round was already recorded');
      const round = buildRound(session, session.bankerId, session.rules, action.bankerHand, action.entries);
      const recorded: RecordedRound = {
        id: action.id,
        number: session.rounds.length + 1,
        playedAt: action.at,
        editedAt: null,
        flaggedBy: [],
        round,
      };
      const betsUsed = new Map(action.entries.map((e) => [e.playerId, e.bet]));
      let next: Session = {
        ...session,
        rounds: [...session.rounds, recorded],
        players: session.players.map((p) => ({ ...p, bet: betsUsed.get(p.id) ?? p.bet })),
      };
      const every = next.settings.autoRotateEvery;
      if (every !== null && next.rounds.length - next.bankerSinceRound >= every && next.players.length >= 2) {
        next = applyAction(next, { type: 'passBank' });
      }
      return next;
    }

    case 'editRound': {
      const existing = session.rounds.find((r) => r.id === action.id);
      if (!existing) fail('That round no longer exists');
      // The banker and house rules stay as they were when the round was played.
      const round = buildRound(
        session,
        existing.round.bankerId,
        existing.round.rules,
        action.bankerHand,
        action.entries,
      );
      return {
        ...session,
        rounds: session.rounds.map((r) => (r.id === action.id ? { ...r, round, editedAt: action.at, flaggedBy: [] } : r)),
      };
    }

    case 'deleteRound': {
      if (!session.rounds.some((r) => r.id === action.id)) fail('That round no longer exists');
      const rounds = session.rounds
        .filter((r) => r.id !== action.id)
        .map((r, i) => ({ ...r, number: i + 1 }));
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
  return balancesFromTransfers(sessionTransfers(session), session.players.map((p) => p.id));
}

export function sessionTransfers(session: Session): Transfer[] {
  return session.rounds.flatMap((r) => roundTransfers(r.round));
}

export function findPlayer(session: Session, id: PlayerId): Player | undefined {
  return session.players.find((p) => p.id === id);
}

/** Who gets the bank next: seating order, skipping anyone sitting out. */
export function nextInSeat(players: Player[], currentId: PlayerId): PlayerId | undefined {
  const index = players.findIndex((p) => p.id === currentId);
  if (index === -1) return players[0]?.id;
  const others = [...players.slice(index + 1), ...players.slice(0, index)];
  return (others.find((p) => !p.sittingOut) ?? others[0])?.id;
}

/** Bring a game saved by an older version of the app up to date. */
export function upgradeSession(saved: Session): Session {
  return {
    ...saved,
    players: saved.players.map((p) => ({ ...p, sittingOut: p.sittingOut ?? false })),
    rounds: saved.rounds.map((r) => ({ ...r, flaggedBy: r.flaggedBy ?? [] })),
  };
}

/** A sensible starting bet: the house minimum, or $1 if the minimum is 0. */
export function defaultBet(rules: BlackjackRules): Cents {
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

function checkBet(rules: BlackjackRules, bet: Cents): void {
  if (!Number.isSafeInteger(bet) || bet <= 0) fail('Bet must be more than $0');
  if (bet < rules.minBet) fail('Bet is below the table minimum');
  if (rules.maxBet !== null && bet > rules.maxBet) fail('Bet is above the table maximum');
}

function clampBet(rules: BlackjackRules, bet: Cents): Cents {
  const atLeast = Math.max(bet, rules.minBet, 1);
  return rules.maxBet === null ? atLeast : Math.min(atLeast, rules.maxBet);
}

function playedIn(round: BlackjackRound, id: PlayerId): boolean {
  return round.bankerId === id || round.entries.some((e) => e.playerId === id);
}

function buildRound(
  session: Session,
  bankerId: PlayerId,
  rules: BlackjackRules,
  bankerHand: Hand,
  entries: RoundEntry[],
): BlackjackRound {
  if (entries.length === 0) fail('At least one player has to play the round');
  for (const entry of entries) {
    if (!findPlayer(session, entry.playerId)) fail('That player is not at the table');
  }
  const round: BlackjackRound = { bankerId, bankerHand, entries, rules };
  const problems = validateRound(round);
  if (problems.length > 0) {
    // Problems mention player ids; show names instead.
    const readable = problems.map((msg) =>
      session.players.reduce((text, p) => text.replaceAll(p.id, p.name), msg),
    );
    fail(readable.join('; '));
  }
  return round;
}
