/**
 * What phones and the room server say to each other.
 *
 * Creating and joining are plain HTTP requests that return a secret token. The phone
 * then opens a WebSocket, says hello with the token, and from there sends actions and
 * receives the whole room after every change. Sending everything each time keeps phones
 * simple: reconnecting is just "take the latest snapshot".
 */
import type { PlayerId } from './ledger.js';
import type { PayNowNumbers } from './paynow.js';
import type { Room, RoomAction } from './room.js';

export interface JoinRequest {
  name: string;
  mascot: string;
}

/** What anyone holding the code can see before joining: enough to pick a free mascot. */
export interface RoomPreview {
  code: string;
  mascots: string[];
}

/** The token proves which seat is yours, so it is only ever sent to that phone. */
export interface SeatCredentials {
  code: string;
  playerId: PlayerId;
  token: string;
}

export type ClientMessage =
  | { type: 'hello'; token: string }
  | { type: 'action'; requestId: string; action: RoomAction }
  /** Your own PayNow number, or null to remove it. Kept apart from the room, which everyone sees. */
  | { type: 'setPayNow'; requestId: string; mobile: string | null };

export type ServerMessage =
  | {
      type: 'snapshot';
      room: Room;
      online: PlayerId[];
      /** Only the numbers this phone may see; see visiblePayNow. */
      payNow: PayNowNumbers;
      notice: string | null;
    }
  | { type: 'done'; requestId: string }
  | { type: 'rejected'; requestId: string; message: string };

/** Heartbeat, answered by Cloudflare without waking the room up. */
export const PING = 'ping';
export const PONG = 'pong';

/** WebSocket close codes the phone should not retry after. */
export const CLOSE_NOT_IN_ROOM = 4001;
export const CLOSE_ROOM_GONE = 4004;
