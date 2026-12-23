/**
 * The live link between this phone and its room.
 *
 * Phones drop connections constantly: the screen locks, someone takes a call, the Wi-Fi
 * reaches only half the flat. So losing the connection is treated as normal. It retries
 * by itself, checks the line whenever the app comes back to the foreground, and every
 * reconnect starts with a full, fresh copy of the room.
 */
import {
  CLOSE_NOT_IN_ROOM,
  CLOSE_ROOM_GONE,
  PING,
  PONG,
  type ClientMessage,
  type PayNowNumbers,
  type PlayerId,
  type Room,
  type RoomAction,
  type SeatCredentials,
  type ServerMessage,
} from '@whochng/core';

export interface RoomState {
  /** removed / gone are final; the others sort themselves out. */
  status: 'connecting' | 'live' | 'reconnecting' | 'removed' | 'gone';
  room: Room | null;
  online: PlayerId[];
  payNow: PayNowNumbers;
}

export const INITIAL_STATE: RoomState = { status: 'connecting', room: null, online: [], payNow: {} };

const PING_EVERY = 20_000;
/** Nothing heard for this long (two missed pings) means the line is dead. */
const SILENCE_LIMIT = 45_000;
const WAKE_CHECK = 4_000;
const REPLY_LIMIT = 10_000;
const MAX_RETRY_DELAY = 8_000;

export class RoomConnection {
  private state = INITIAL_STATE;
  private listeners = new Set<() => void>();
  private socket: WebSocket | null = null;
  private lastHeard = 0;
  private attempts = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private heartbeat: ReturnType<typeof setInterval>;
  private waiting = new Map<string, (problem: string | null) => void>();
  private nextRequest = 0;

  constructor(
    private seat: SeatCredentials,
    private onNotice: (notice: string) => void,
  ) {
    this.heartbeat = setInterval(this.beat, PING_EVERY);
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('online', this.wake);
    this.connect();
  }

  // For React's useSyncExternalStore.
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getState = (): RoomState => this.state;

  /** Both resolve to null once the server has saved it, or to a message explaining why not. */
  act = (action: RoomAction) => this.request((requestId) => ({ type: 'action', requestId, action }));
  setPayNow = (mobile: string | null) => this.request((requestId) => ({ type: 'setPayNow', requestId, mobile }));

  private request(message: (requestId: string) => ClientMessage): Promise<string | null> {
    if (this.state.status !== 'live') return Promise.resolve('No connection right now. Trying to reconnect…');
    const requestId = String(this.nextRequest++);
    return new Promise((resolve) => {
      const timer = setTimeout(() => this.answer(requestId, 'No answer from the room. Try again.'), REPLY_LIMIT);
      this.waiting.set(requestId, (problem) => {
        clearTimeout(timer);
        resolve(problem);
      });
      this.send(message(requestId));
    });
  }

  close(): void {
    clearInterval(this.heartbeat);
    clearTimeout(this.retryTimer);
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('online', this.wake);
    this.hangUp();
    this.listeners.clear();
  }

  // --------------------------------------------------------------------------

  private connect(): void {
    clearTimeout(this.retryTimer);
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${scheme}://${location.host}/api/rooms/${this.seat.code}/live`);
    this.socket = socket;
    this.lastHeard = Date.now();

    // Events from a socket we've already given up on are ignored.
    const current = () => this.socket === socket;
    socket.onopen = () => current() && this.send({ type: 'hello', token: this.seat.token });
    socket.onmessage = (event) => current() && this.receive(String(event.data));
    socket.onclose = (event) => current() && this.dropped(event.code);
  }

  private receive(data: string): void {
    this.lastHeard = Date.now();
    if (data === PONG) return;
    const message = JSON.parse(data) as ServerMessage;
    switch (message.type) {
      case 'snapshot':
        this.attempts = 0;
        this.setState({ status: 'live', room: message.room, online: message.online, payNow: message.payNow });
        if (message.notice) this.onNotice(message.notice);
        break;
      case 'done':
        this.answer(message.requestId, null);
        break;
      case 'rejected':
        this.answer(message.requestId, message.message);
        break;
    }
  }

  private dropped(code?: number): void {
    this.hangUp();
    if (code === CLOSE_NOT_IN_ROOM) return this.setState({ ...this.state, status: 'removed' });
    if (code === CLOSE_ROOM_GONE) return this.setState({ ...this.state, status: 'gone' });

    this.setState({ ...this.state, status: this.state.room ? 'reconnecting' : 'connecting' });
    // 0.5s, 1s, 2s… with some randomness so a whole table doesn't retry in step.
    const delay = Math.min(MAX_RETRY_DELAY, 500 * 2 ** this.attempts++) * (0.75 + Math.random() / 2);
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  private hangUp(): void {
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    for (const id of [...this.waiting.keys()]) {
      this.answer(id, 'The connection dropped. Check the table, then try again if needed.');
    }
  }

  private beat = (): void => {
    if (this.state.status !== 'live') return;
    if (Date.now() - this.lastHeard > SILENCE_LIMIT) this.dropped();
    else this.socket?.send(PING);
  };

  /** Back in the foreground, or back online: don't wait for a timer to find out. */
  private wake = (): void => {
    const { status } = this.state;
    if (document.visibilityState !== 'visible' || status === 'gone' || status === 'removed') return;
    if (status !== 'live') {
      this.attempts = 0;
      this.hangUp();
      this.connect();
      return;
    }
    const askedAt = Date.now();
    this.socket?.send(PING);
    setTimeout(() => {
      if (this.state.status === 'live' && this.lastHeard < askedAt) this.dropped();
    }, WAKE_CHECK);
  };

  private send(message: ClientMessage): void {
    this.socket?.send(JSON.stringify(message));
  }

  private answer(requestId: string, problem: string | null): void {
    this.waiting.get(requestId)?.(problem);
    this.waiting.delete(requestId);
  }

  private setState(next: RoomState): void {
    this.state = next;
    for (const listener of this.listeners) listener();
  }
}
