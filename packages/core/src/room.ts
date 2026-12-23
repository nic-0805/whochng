/**
 * A room: one game session shared by several phones.
 *
 * On a single phone everyone trusts whoever is holding it. In a room each person
 * acts for themselves, so every action is checked against who sent it:
 *
 *   host    created the room. Sets the rules, and backs up a banker whose phone died.
 *   banker  deals, enters results, passes the bank, sets the bet limits.
 *   player  sets their own bet, sits out, and can flag a round that looks wrong.
 *
 * The server enforces this with `applyRoomAction`. The app uses the same `accessFor`
 * to decide which buttons to show, so the two can't disagree.
 */
import type { BlackjackRules } from './blackjack/rules.js';
import type { PlayerId } from './ledger.js';
import {
  SessionError,
  applyAction,
  createSession,
  findPlayer,
  type RecordedRound,
  type Session,
  type SessionAction,
} from './session.js';

/** Consonants only: nothing that looks like a digit, and no accidental words. */
export const ROOM_CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
export const ROOM_CODE_LENGTH = 4;
/** Far beyond any real night; keeps a room from growing without limit. */
export const MAX_ROUNDS = 500;

/**
 * lobby    people are still joining
 * betting  players can change their bets
 * dealt    cards are out and bets are locked until the banker saves the round
 */
export type RoomPhase = 'lobby' | 'betting' | 'dealt';

export interface Room {
  version: 1;
  code: string;
  hostId: PlayerId | null;
  phase: RoomPhase;
  session: Session;
}

export type RoomAction =
  | Exclude<SessionAction, { type: 'addPlayer' }>
  | { type: 'startGame' }
  | { type: 'lockBets' }
  | { type: 'unlockBets' }
  | { type: 'setHost'; playerId: PlayerId }
  | { type: 'claimHost' };

export interface ActionContext {
  actorId: PlayerId;
  /** Server time. Timestamps sent by phones are ignored. */
  now: number;
  isOnline: (id: PlayerId) => boolean;
}

export function createRoom(code: string, now: number): Room {
  return { version: 1, code, hostId: null, phase: 'lobby', session: createSession(now) };
}

/** Tidy up a typed code (" bc-df " → "BCDF"). Returns null if it can't be a room code. */
export function normalizeRoomCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  const valid = code.length === ROOM_CODE_LENGTH && [...code].every((c) => ROOM_CODE_ALPHABET.includes(c));
  return valid ? code : null;
}

/** Seat a new player. The first person in becomes the host. */
export function joinRoom(room: Room, player: { id: PlayerId; name: string; mascot: string }): Room {
  const session = applyAction(room.session, { type: 'addPlayer', ...player });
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

/** Deal, enter results and move the bank. The host can step in for a banker whose phone died. */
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

// ---------------------------------------------------------------------------

export function applyRoomAction(room: Room, action: RoomAction, context: ActionContext): Room {
  const { actorId, now } = context;
  const { session } = room;
  if (!findPlayer(session, actorId)) fail('You are not in this room');
  const access = accessFor(room, actorId);
  const allow = (allowed: boolean, message: string) => {
    if (!allowed) fail(message);
  };
  const notMidRound = () => {
    if (room.phase === 'dealt') fail('Finish this round first');
  };
  const run = (sessionAction: SessionAction): Room => ({ ...room, session: applyAction(session, sessionAction) });

  switch (action.type) {
    case 'startGame':
      allow(access.isHost, 'Only the host can start the game');
      if (room.phase !== 'lobby') return room;
      if (session.players.length < 2) fail('Need at least 2 players to start');
      return { ...room, phase: 'betting' };

    case 'lockBets':
      allow(canRunRounds(access), 'Only the banker can lock the bets');
      if (room.phase === 'lobby') fail('The game has not started yet');
      return { ...room, phase: 'dealt' };

    case 'unlockBets':
      allow(canRunRounds(access), 'Only the banker can open the bets again');
      return room.phase === 'dealt' ? { ...room, phase: 'betting' } : room;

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
      notMidRound();
      const next = run(action);
      const { players } = next.session;
      const hostGone = room.hostId === action.id;
      const newHost = players.find((p) => context.isOnline(p.id)) ?? players[0];
      return {
        ...next,
        hostId: hostGone ? (newHost?.id ?? null) : room.hostId,
        phase: players.length < 2 ? 'lobby' : room.phase,
      };
    }

    case 'setBet':
      allow(canActFor(access, action.playerId), 'You can only change your own bet');
      if (room.phase === 'dealt') fail('Bets are locked for this round');
      return run(action);

    case 'setSittingOut':
      allow(canActFor(access, action.playerId) || canRunRounds(access), 'You can only sit out for yourself');
      notMidRound();
      return run(action);

    case 'setRules':
      if (rulesAccess(access) === 'bets') {
        allow(onlyBetLimitsDiffer(session.rules, action.rules), 'The banker can only change the bet limits');
      } else {
        allow(rulesAccess(access) === 'all', 'Only the host can change the house rules');
      }
      notMidRound();
      return run(action);

    case 'setSettings':
      allow(access.isHost, 'Only the host can change the house rules');
      return run(action);

    case 'setBanker':
    case 'passBank':
      allow(canRunRounds(access), 'Only the banker can pass the bank');
      notMidRound();
      return run(action);

    case 'recordRound':
      allow(canRunRounds(access), 'Only the banker can enter results');
      // A phone that lost signal mid-save will send the same round again.
      if (session.rounds.some((r) => r.id === action.id)) return room;
      if (room.phase !== 'dealt') fail('This round was already saved, or the bets were never locked');
      if (session.rounds.length >= MAX_ROUNDS) fail(`A room can hold at most ${MAX_ROUNDS} rounds`);
      return { ...run({ ...action, at: now }), phase: 'betting' };

    case 'editRound':
    case 'deleteRound':
    case 'clearFlags': {
      const recorded = session.rounds.find((r) => r.id === action.id);
      if (!recorded) fail('That round no longer exists');
      allow(canFixRound(access, recorded), 'Only the banker can change a past round');
      return run(action.type === 'editRound' ? { ...action, at: now } : action);
    }

    case 'flagRound':
      allow(canActFor(access, action.playerId), 'You can only flag a round for yourself');
      return run(action);
  }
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
    case 'lockBets':
      return 'Bets locked. Good luck!';
    case 'unlockBets':
      return 'Bets are open again';
    case 'setHost':
    case 'claimHost':
      return before.hostId === after.hostId ? null : `${name(after.hostId)} is now the host`;
    case 'setBanker':
    case 'passBank':
      return before.session.bankerId === after.session.bankerId ? null : `${name(after.session.bankerId)} has the bank`;
    case 'removePlayer':
      return action.id === actorId ? `${actor} left` : `${actor} removed ${name(action.id)}`;
    case 'setRules':
    case 'setSettings':
      return `${actor} changed the house rules`;
    case 'editRound':
      return `${actor} edited round ${roundNumber(action.id)}`;
    case 'deleteRound':
      return `${actor} deleted round ${roundNumber(action.id)}`;
    case 'flagRound':
      return action.flagged ? `${actor} flagged round ${roundNumber(action.id)}` : null;
    default:
      return null;
  }
}

function onlyBetLimitsDiffer(a: BlackjackRules, b: BlackjackRules): boolean {
  const { minBet: _a1, maxBet: _a2, specials: aSpecials, ...restA } = a;
  const { minBet: _b1, maxBet: _b2, specials: bSpecials, ...restB } = b;
  const same = (x: object, y: object) =>
    Object.keys(x).every((key) => x[key as keyof typeof x] === y[key as keyof typeof y]);
  return (
    same(restA, restB) &&
    Object.keys(aSpecials).every((kind) =>
      same(aSpecials[kind as keyof typeof aSpecials], bSpecials[kind as keyof typeof bSpecials]),
    )
  );
}

function fail(message: string): never {
  throw new SessionError(message);
}
