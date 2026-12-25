/**
 * One room = one Durable Object: a tiny server with its own memory and storage that
 * exists in exactly one place in the world. Every phone in the room talks to the same
 * one, and it handles one message at a time, so there is a single truth and no races.
 *
 * It uses WebSocket hibernation: between messages Cloudflare can put the object to sleep
 * while phones stay connected. That's why nothing important lives only in memory: the
 * room is in storage, and "whose socket is this" is attached to the socket itself.
 */
import { DurableObject } from 'cloudflare:workers';
import {
  CLOSE_NOT_IN_ROOM,
  CLOSE_ROOM_GONE,
  PING,
  PONG,
  SessionError,
  applyRoomAction,
  createRoom,
  describeChange,
  findPlayer,
  joinRoom,
  normalizeMobile,
  sessionBalances,
  settle,
  visiblePayNow,
  type JoinRequest,
  type PayNowNumbers,
  type PlayerId,
  type Room,
  type RoomAction,
  type RoomPreview,
  type SeatCredentials,
  type ServerMessage,
} from '@whochng/core';
import { parseClientMessage } from './validation';

const HOUR = 60 * 60 * 1000;
/** Rooms are deleted this long after the last activity. */
export const ROOM_LIFETIME = 24 * HOUR;
/** Phones ping every 20 seconds. After this long without one, treat them as gone. */
const ONLINE_WINDOW = 60 * 1000;

/** Secret token → seat. Never leaves this object. */
type Seats = Record<string, PlayerId>;

interface SocketInfo {
  playerId: PlayerId;
  connectedAt: number;
}

export type JoinResult = { ok: true; seat: SeatCredentials } | { ok: false; status: number; message: string };

export class RoomObject extends DurableObject<Env> {
  private room: Room | null;
  private seats: Seats;
  /** Phone numbers live outside the room so they can't slip into a snapshot by accident. */
  private payNow: PayNowNumbers;
  private expiresAt: number;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const { kv } = ctx.storage;
    // Rooms only live for a day, so one saved by an older version is dropped, not converted.
    if (kv.get<Room>('room')?.version !== 2) for (const key of ['room', 'seats', 'payNow']) kv.delete(key);
    this.room = kv.get<Room>('room') ?? null;
    this.seats = kv.get<Seats>('seats') ?? {};
    this.payNow = kv.get<PayNowNumbers>('payNow') ?? {};
    this.expiresAt = kv.get<number>('expiresAt') ?? 0;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
  }

  // --- Called by the Worker -------------------------------------------------

  /** Open a new room under this code. Returns null if the code is already in use. */
  async create(code: string, host: JoinRequest): Promise<JoinResult | null> {
    if (this.room) return null;
    return this.seat(createRoom(code, Date.now()), host);
  }

  async join(player: JoinRequest): Promise<JoinResult> {
    if (!this.room) return { ok: false, status: 404, message: "That room doesn't exist. Check the code?" };
    return this.seat(this.room, player);
  }

  /** What someone with the code can see before joining. */
  async preview(): Promise<RoomPreview | null> {
    if (!this.room) return null;
    return { code: this.room.code, mascots: this.room.session.players.map((p) => p.mascot) };
  }

  /** A phone opening its live connection. It isn't trusted until it says hello with a token. */
  override async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    if (this.room) {
      this.ctx.acceptWebSocket(server);
    } else {
      // Accept, then close, because browsers can't see why an upgrade was refused.
      server.accept();
      server.close(CLOSE_ROOM_GONE, 'Room not found');
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  // --- Live connections -----------------------------------------------------

  override async webSocketMessage(socket: WebSocket, data: string | ArrayBuffer): Promise<void> {
    const message = typeof data === 'string' ? parseClientMessage(data) : null;
    if (!message) return socket.close(1008, 'Message not understood');
    if (!this.room) return socket.close(CLOSE_ROOM_GONE, 'Room not found');

    if (message.type === 'hello') {
      const playerId = this.seats[message.token];
      if (!playerId) return socket.close(CLOSE_NOT_IN_ROOM, 'Not in this room');
      socket.serializeAttachment({ playerId, connectedAt: Date.now() } satisfies SocketInfo);
      this.touch();
      this.broadcast(null);
      return;
    }

    const actorId = infoOf(socket)?.playerId;
    if (!actorId) return socket.close(CLOSE_NOT_IN_ROOM, 'Say hello first');
    try {
      if (message.type === 'action') this.apply(message.action, actorId);
      else this.setPayNow(actorId, message.mobile);
      send(socket, { type: 'done', requestId: message.requestId });
    } catch (error) {
      if (!(error instanceof SessionError)) throw error;
      send(socket, { type: 'rejected', requestId: message.requestId, message: error.message });
    }
  }

  override async webSocketClose(socket: WebSocket): Promise<void> {
    this.dropped(socket);
  }

  override async webSocketError(socket: WebSocket): Promise<void> {
    this.dropped(socket);
  }

  /** Nobody has touched the room for a day: forget everything. */
  override async alarm(): Promise<void> {
    if (Date.now() < this.expiresAt) {
      await this.ctx.storage.setAlarm(this.expiresAt);
      return;
    }
    for (const socket of this.ctx.getWebSockets()) socket.close(CLOSE_ROOM_GONE, 'Room expired');
    this.room = null;
    this.seats = {};
    this.payNow = {};
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  // --------------------------------------------------------------------------

  private seat(room: Room, { name, mascot }: JoinRequest): JoinResult {
    const playerId = randomHex(4);
    try {
      this.saveRoom(joinRoom(room, { id: playerId, name, mascot }, Date.now()));
    } catch (error) {
      if (!(error instanceof SessionError)) throw error;
      return { ok: false, status: 409, message: error.message };
    }
    const token = randomHex(16);
    this.saveSeats({ ...this.seats, [token]: playerId });
    this.touch();
    this.broadcast(`${this.room!.session.players.at(-1)!.name} joined`);
    return { ok: true, seat: { code: room.code, playerId, token } };
  }

  private apply(action: RoomAction, actorId: PlayerId): void {
    const before = this.room!;
    const online = new Set(this.online());
    const after = applyRoomAction(before, action, {
      actorId,
      now: Date.now(),
      isOnline: (id) => online.has(id),
    });
    if (after === before) return;

    this.saveRoom(after);
    const gone = before.session.players.find((p) => !findPlayer(after.session, p.id))?.id;
    if (gone) this.savePayNow(gone, null);
    this.touch();
    this.broadcast(describeChange(before, after, action, actorId), actorId);

    if (gone) {
      this.saveSeats(Object.fromEntries(Object.entries(this.seats).filter(([, id]) => id !== gone)));
      for (const socket of this.ctx.getWebSockets()) {
        if (infoOf(socket)?.playerId === gone) socket.close(CLOSE_NOT_IN_ROOM, 'No longer in this room');
      }
    }
  }

  private setPayNow(playerId: PlayerId, text: string | null): void {
    const mobile = text === null ? null : normalizeMobile(text);
    if (text !== null && mobile === null) throw new SessionError('Enter a Singapore mobile number, like 9123 4567');
    this.savePayNow(playerId, mobile);
    this.touch();
    this.broadcast(null);
  }

  private savePayNow(playerId: PlayerId, mobile: string | null): void {
    const { [playerId]: _old, ...others } = this.payNow;
    this.payNow = mobile === null ? others : { ...others, [playerId]: mobile };
    this.ctx.storage.kv.put('payNow', this.payNow);
  }

  private saveRoom(room: Room): void {
    this.room = room;
    this.ctx.storage.kv.put('room', room);
  }

  private saveSeats(seats: Seats): void {
    this.seats = seats;
    this.ctx.storage.kv.put('seats', seats);
  }

  /** Push the deletion date back. Written at most hourly; exact timing doesn't matter. */
  private touch(): void {
    const expiresAt = Date.now() + ROOM_LIFETIME;
    if (expiresAt - this.expiresAt < HOUR) return;
    this.expiresAt = expiresAt;
    this.ctx.storage.kv.put('expiresAt', expiresAt);
    void this.ctx.storage.setAlarm(expiresAt);
  }

  private dropped(socket: WebSocket): void {
    if (this.room && infoOf(socket)) this.broadcast(null, null, socket);
  }

  /** Players with a live connection that has been heard from recently. */
  private online(except?: WebSocket): PlayerId[] {
    const ids = new Set<PlayerId>();
    for (const socket of this.ctx.getWebSockets()) {
      const info = infoOf(socket);
      if (!info || socket === except || socket.readyState !== WebSocket.OPEN) continue;
      const lastPing = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0;
      if (Date.now() - Math.max(lastPing, info.connectedAt) < ONLINE_WINDOW) ids.add(info.playerId);
    }
    return [...ids];
  }

  /** Send the latest room to every phone. The notice skips whoever caused it. */
  private broadcast(notice: string | null, actorId: PlayerId | null = null, except?: WebSocket): void {
    if (!this.room) return;
    const online = this.online(except);
    const payments = settle(sessionBalances(this.room.session));
    for (const socket of this.ctx.getWebSockets()) {
      const info = infoOf(socket);
      if (!info || socket === except) continue;
      send(socket, {
        type: 'snapshot',
        room: this.room,
        online,
        payNow: visiblePayNow(this.payNow, payments, info.playerId),
        notice: info.playerId === actorId ? null : notice,
      });
    }
  }
}

function infoOf(socket: WebSocket): SocketInfo | null {
  return socket.deserializeAttachment() as SocketInfo | null;
}

function send(socket: WebSocket, message: ServerMessage): void {
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // The phone just disconnected. It gets a fresh snapshot when it comes back.
  }
}

function randomHex(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
