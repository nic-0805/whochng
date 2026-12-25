/**
 * A room: one game session shared by several phones.
 *
 * On a single phone everyone trusts whoever is holding it. In a room each person
 * acts for themselves, so every action is checked against who sent it:
 *
 *   host    created the room. Sets the rules, and backs up a banker whose phone died.
 *   player  taps their own result, sets their own bet, sits out, flags a wrong round, leaves.
 *   banker  can also tap for anyone who forgot, passes the bank, sets the bet limits.
 *
 * The server enforces this with `applyRoomAction`. The app uses the same `accessFor`
 * to decide which buttons to show, so the two can't disagree.
 */
import type { PlayerId } from './ledger.js';
import { formatCents } from './money.js';
import { entryAmount } from './round.js';
import { SPECIAL_KINDS, type HouseRules } from './rules.js';
import {
  SessionError,
  applyAction,
  createSession,
  findPlayer,
  isMidRound,
  waitingFor,
  type RecordedRound,
  type Session,
  type SessionAction,
} from './session.js';

/** Consonants only: nothing that looks like a digit, and no accidental words. */
export const ROOM_CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
export const ROOM_CODE_LENGTH = 4;
/** Far beyond any real night; keeps a room from growing without limit. */
export const MAX_ROUNDS = 500;

/** lobby: people are still joining, and the host hasn't started the game. */
export type RoomPhase = 'lobby' | 'playing';

export interface Room {
  version: 2;
  code: string;
  hostId: PlayerId | null;
  phase: RoomPhase;
  session: Session;
}

export type RoomAction =
  | Exclude<SessionAction, { type: 'addPlayer' }>
  | { type: 'startGame' }
  | { type: 'setHost'; playerId: PlayerId }
  | { type: 'claimHost' };

export interface ActionContext {
  actorId: PlayerId;
  /** Server time. Timestamps sent by phones are ignored. */
  now: number;
  isOnline: (id: PlayerId) => boolean;
}

export function createRoom(code: string, now: number): Room {
  return { version: 2, code, hostId: null, phase: 'lobby', session: createSession(now) };
}

/** Tidy up a typed code (" bc-df " → "BCDF"). Returns null if it can't be a room code. */
export function normalizeRoomCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  const valid = code.length === ROOM_CODE_LENGTH && [...code].every((c) => ROOM_CODE_ALPHABET.includes(c));
  return valid ? code : null;
}

/** Seat a new player. The first person in becomes the host. */
export function joinRoom(room: Room, player: { id: PlayerId; name: string; mascot: string }, now: number): Room {
  const session = applyAction(room.session, { type: 'addPlayer', ...player }, now);
  return { ...room, session, hostId: room.hostId ?? player.id };
}

// ---------------------------------------------------------------------------
// Who can do what

export interface Access {
  /** Whose phone this is. null = one phone shared by the whole table. */
  meId: PlayerId | null;
  isHost: boolean;
  isBanker: boolean;
}

/** Everything is allowed: one phone passed around the table. */
export const SHARED_PHONE: Access = { meId: null, isHost: true, isBanker: true };

export function accessFor(room: Room, id: PlayerId): Access {
  return { meId: id, isHost: room.hostId === id, isBanker: room.session.bankerId === id };
}

/** Tap results for anyone and move the bank. The host can step in for a banker whose phone died. */
export function canRunRounds(access: Access): boolean {
  return access.isBanker || access.isHost;
}

/** 'all' house rules, just the 'bets' limits, or 'none'. */
export function rulesAccess(access: Access): 'all' | 'bets' | 'none' {
  return access.isHost ? 'all' : access.isBanker ? 'bets' : 'none';
}

export function canActFor(access: Access, playerId: PlayerId): boolean {
  return access.meId === null || access.meId === playerId;
}

export function canRemove(access: Access, playerId: PlayerId): boolean {
  return access.isHost || canActFor(access, playerId);
}

/** Fix a past round: whoever banked it, the current banker, or the host. */
export function canFixRound(access: Access, recorded: RecordedRound): boolean {
  return canRunRounds(access) || access.meId === recorded.round.bankerId;
}

/**
 * Tap or change someone's result. Your own: in the round being played, and in the one that
 * just finished, because the last person to tap ends the round. Anyone else's: see above.
 */
export function canSetResult(access: Access, session: Session, roundId: string, playerId: PlayerId): boolean {
  const recorded = session.rounds.find((r) => r.id === roundId);
  const recent = !recorded || recorded === session.rounds.at(-1);
  if (recent && canActFor(access, playerId)) return true;
  return recorded ? canFixRound(access, recorded) : canRunRounds(access);
}

/** Your bet stays put from the first result of a round until yours is in. */
export function betIsFixed(session: Session, playerId: PlayerId): boolean {
  return isMidRound(session) && waitingFor(session).some((p) => p.id === playerId);
}

// ---------------------------------------------------------------------------

export function applyRoomAction(room: Room, action: RoomAction, context: ActionContext): Room {
  const { actorId, now } = context;
  const { session } = room;
  if (!findPlayer(session, actorId)) fail('You are not in this room');
  const access = accessFor(room, actorId);
  const allow = (allowed: boolean, message: string) => {
    if (!allowed) fail(message);
  };
  const run = (sessionAction: SessionAction): Room => {
    const next = applyAction(session, sessionAction, now);
    return next === session ? room : { ...room, session: next };
  };

  switch (action.type) {
    case 'startGame':
      allow(access.isHost, 'Only the host can start the game');
      if (room.phase !== 'lobby') return room;
      if (session.players.length < 2) fail('Need at least 2 players to start');
      return { ...room, phase: 'playing' };

    case 'setHost':
      allow(access.isHost, 'Only the host can pick a new host');
      if (!findPlayer(session, action.playerId)) fail('That player is not at the table');
      return { ...room, hostId: action.playerId };

    case 'claimHost': {
      if (access.isHost) return room;
      const host = room.hostId ? findPlayer(session, room.hostId) : undefined;
      if (host && context.isOnline(host.id)) fail(`${host.name} is still connected`);
      return { ...room, hostId: actorId };
    }

    case 'updatePlayer':
      allow(canActFor(access, action.id), 'You can only change your own name and mascot');
      return run(action);

    case 'removePlayer': {
      allow(canRemove(access, action.id), 'Only the host can remove other players');
      return afterGoing(run(action), context);
    }

    case 'leave':
      allow(canActFor(access, action.playerId), 'You can only leave for yourself');
      return afterGoing(run(action), context);

    case 'setBet':
      allow(canActFor(access, action.playerId), 'You can only change your own bet');
      if (betIsFixed(session, action.playerId)) fail('Results are coming in. Change your bet after this round.');
      return run(action);

    case 'setSittingOut':
      allow(canActFor(access, action.playerId) || canRunRounds(access), 'You can only sit out for yourself');
      return run(action);

    case 'setRules':
      if (rulesAccess(access) === 'bets') {
        allow(onlyBetLimitsDiffer(session.rules, action.rules), 'The banker can only change the bet limits');
      } else {
        allow(rulesAccess(access) === 'all', 'Only the host can change the house rules');
      }
      if (isMidRound(session)) fail('Finish this round first');
      return run(action);

    case 'setSettings':
      allow(access.isHost, 'Only the host can change the house rules');
      return run(action);

    case 'setBanker':
    case 'passBank':
      allow(canRunRounds(access), 'Only the banker can pass the bank');
      return run(action);

    case 'setResults': {
      if (room.phase === 'lobby') fail('The game has not started yet');
      const recorded = session.rounds.find((r) => r.id === action.roundId);
      for (const { playerId, bet } of action.results) {
        const message = recorded ? 'Only the banker can change a past round' : 'You can only tap your own result';
        allow(canSetResult(access, session, action.roundId, playerId), message);
        if (bet !== undefined && recorded)
          allow(canFixRound(access, recorded), 'Only the banker can change a past bet');
      }
      if (!recorded && session.rounds.length >= MAX_ROUNDS) fail(`A room can hold at most ${MAX_ROUNDS} rounds`);
      return run(action);
    }

    case 'clearResult': {
      const recorded = session.rounds.find((r) => r.id === action.roundId);
      if (recorded) allow(canFixRound(access, recorded), 'Only the banker can change a past round');
      else
        allow(canSetResult(access, session, action.roundId, action.playerId), 'You can only take back your own result');
      return run(action);
    }

    case 'deleteRound':
    case 'clearFlags': {
      const recorded = session.rounds.find((r) => r.id === action.id);
      if (!recorded) fail('That round no longer exists');
      allow(canFixRound(access, recorded), 'Only the banker can change a past round');
      return run(action);
    }

    case 'flagRound':
      allow(canActFor(access, action.playerId), 'You can only flag a round for yourself');
      return run(action);
  }
}

/** If it was the host whose seat is gone, someone else is the host now. */
function afterGoing(room: Room, { isOnline }: ActionContext): Room {
  const { players } = room.session;
  const host = players.find((p) => p.id === room.hostId) ?? players.find((p) => isOnline(p.id)) ?? players[0];
  return { ...room, hostId: host?.id ?? null, phase: players.length < 2 ? 'lobby' : room.phase };
}

/** What to tell everyone else about a change, or null if it isn't worth interrupting them. */
export function describeChange(before: Room, after: Room, action: RoomAction, actorId: PlayerId): string | null {
  const name = (id: PlayerId | null) =>
    (id && (findPlayer(after.session, id) ?? findPlayer(before.session, id))?.name) || 'Someone';
  const actor = name(actorId);
  const roundNumber = (id: string) => before.session.rounds.find((r) => r.id === id)?.number;

  switch (action.type) {
    case 'startGame':
      return `Game on! ${name(after.session.bankerId)} has the bank`;
    case 'setHost':
    case 'claimHost':
      return before.hostId === after.hostId ? null : `${name(after.hostId)} is now the host`;
    case 'setBanker':
    case 'passBank':
      return before.session.bankerId === after.session.bankerId ? null : `${name(after.session.bankerId)} has the bank`;
    case 'removePlayer':
      return action.id === actorId ? `${actor} left` : `${actor} removed ${name(action.id)}`;
    case 'leave': {
      const { bankerId } = after.session;
      const bankMoved = after.phase === 'playing' && bankerId !== before.session.bankerId;
      return bankMoved ? `${actor} left. ${name(bankerId)} has the bank` : `${actor} left`;
    }
    case 'setRules':
    case 'setSettings':
      return `${actor} changed the house rules`;
    case 'setBet': {
      const bet = formatCents(action.bet);
      return isMidRound(after.session) ? `${actor}'s next bet is ${bet}` : `${actor} changed their bet to ${bet}`;
    }
    case 'setResults': {
      // Taps in the open round show up on the table by themselves. Changing the past is news.
      const changed = after.session.rounds.find((r) => r.id === action.roundId);
      if (!changed || roundNumber(action.roundId) === undefined) return null;
      const entry = changed.round.entries.find((e) => e.playerId === action.results[0]?.playerId);
      if (!entry || action.results.length > 1) return `${actor} edited round ${changed.number}`;
      const whose = entry.playerId === actorId ? 'their' : `${name(entry.playerId)}'s`;
      const result =
        entry.outcome === 'draw' ? 'draw' : `${entry.outcome} ${formatCents(Math.abs(entryAmount(entry)))}`;
      return `${actor} changed ${whose} round ${changed.number} result: ${result}`;
    }
    case 'clearResult': {
      const number = roundNumber(action.roundId);
      return number === undefined ? null : `${actor} took ${name(action.playerId)} out of round ${number}`;
    }
    case 'deleteRound':
      return `${actor} deleted round ${roundNumber(action.id)}`;
    case 'flagRound':
      return action.flagged ? `${actor} flagged round ${roundNumber(action.id)}` : null;
    default:
      return null;
  }
}

function onlyBetLimitsDiffer(a: HouseRules, b: HouseRules): boolean {
  return SPECIAL_KINDS.every(
    (kind) =>
      a.specials[kind].enabled === b.specials[kind].enabled &&
      a.specials[kind].multiplier === b.specials[kind].multiplier,
  );
}

function fail(message: string): never {
  throw new SessionError(message);
}
