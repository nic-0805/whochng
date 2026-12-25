import { SELF, env, evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import {
  CLOSE_NOT_IN_ROOM,
  CLOSE_ROOM_GONE,
  PING,
  PONG,
  sessionBalances,
  type Outcome,
  type RoomAction,
  type SeatCredentials,
  type ServerMessage,
} from '@whochng/core';
import { describe, expect, it, vi } from 'vitest';
import { ROOM_LIFETIME } from '../src/room-object';

const API = 'https://whochng.test/api/rooms';
type Snapshot = Extract<ServerMessage, { type: 'snapshot' }>;

let address = 0;
/** Each caller gets its own network address so tests don't trip the rate limits. */
function post(path: string, body: unknown, from = `10.0.0.${++address}`) {
  return SELF.fetch(API + path, {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'CF-Connecting-IP': from },
  });
}

async function createRoom(name = 'Wei'): Promise<SeatCredentials> {
  const response = await post('', { name, mascot: 'kitty' });
  expect(response.status).toBe(201);
  return response.json();
}

async function join(code: string, name: string): Promise<SeatCredentials> {
  const response = await post(`/${code}/join`, { name, mascot: 'pig' });
  expect(response.status).toBe(201);
  return response.json();
}

/** A pretend phone. */
class Phone {
  latest: Snapshot | null = null;
  onSnapshot: (snapshot: Snapshot) => void = () => {};
  notices: string[] = [];
  closed: number | null = null;
  pongs = 0;
  private replies = new Map<string, string | null>();
  private nextId = 0;

  private constructor(private socket: WebSocket) {
    socket.addEventListener('message', (event) => {
      if (event.data === PONG) return void this.pongs++;
      const message = JSON.parse(event.data as string) as ServerMessage;
      if (message.type === 'snapshot') {
        this.latest = message;
        this.onSnapshot(message);
        if (message.notice) this.notices.push(message.notice);
      } else {
        this.replies.set(message.requestId, message.type === 'done' ? null : message.message);
      }
    });
    socket.addEventListener('close', (event) => {
      this.closed = event.code;
    });
    socket.accept();
  }

  setPayNow(mobile: string | null): Promise<string | null> {
    return this.ask({ type: 'setPayNow', mobile });
  }

  static async open(code: string): Promise<Phone> {
    const response = await SELF.fetch(`${API}/${code}/live`, { headers: { Upgrade: 'websocket' } });
    expect(response.status).toBe(101);
    return new Phone(response.webSocket!);
  }

  static async connect(seat: SeatCredentials): Promise<Phone> {
    const phone = await Phone.open(seat.code);
    phone.send({ type: 'hello', token: seat.token });
    await vi.waitFor(() => expect(phone.latest?.online).toContain(seat.playerId));
    return phone;
  }

  send(message: unknown): void {
    this.socket.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  /** Returns null when it worked, or the reason it was refused. */
  act(action: RoomAction): Promise<string | null> {
    return this.ask({ type: 'action', action });
  }

  private async ask(message: object): Promise<string | null> {
    const requestId = String(this.nextId++);
    this.send({ ...message, requestId });
    await vi.waitFor(() => expect(this.replies.has(requestId)).toBe(true));
    return this.replies.get(requestId)!;
  }

  hangUp(): void {
    this.socket.close(1000);
  }
}

async function startedGame() {
  const wei = await createRoom();
  const jiaHui = await join(wei.code, 'Jia Hui');
  const weiPhone = await Phone.connect(wei);
  const jiaHuiPhone = await Phone.connect(jiaHui);
  expect(await weiPhone.act({ type: 'startGame' })).toBeNull();
  return { wei, jiaHui, weiPhone, jiaHuiPhone };
}

/** A tap. Rounds are numbered from "1". */
const tap = (playerId: string, outcome: Outcome, times = 1, roundId = '1'): RoomAction => ({
  type: 'setResults',
  roundId,
  results: [{ playerId, outcome, times }],
});

describe('joining', () => {
  it('gives each person a seat and hides their tokens from everyone else', async () => {
    const wei = await createRoom();
    const jiaHui = await join(wei.code.toLowerCase(), 'Jia Hui');
    expect(jiaHui.code).toBe(wei.code);
    expect(jiaHui.token).not.toBe(wei.token);

    const phone = await Phone.connect(jiaHui);
    expect(phone.latest!.room.session.players.map((p) => p.name)).toEqual(['Wei', 'Jia Hui']);
    expect(phone.latest!.room.hostId).toBe(wei.playerId);
    expect(JSON.stringify(phone.latest)).not.toContain(wei.token);
  });

  it('shows someone with the code which mascots are taken, and nothing else', async () => {
    const wei = await createRoom();
    await join(wei.code, 'Jia Hui');
    const preview = await SELF.fetch(`${API}/${wei.code}`);
    expect(await preview.json()).toEqual({ code: wei.code, mascots: ['kitty', 'pig'] });
  });

  it('explains what went wrong', async () => {
    const { code } = await createRoom();
    const sameName = await post(`/${code}/join`, { name: 'wei', mascot: 'pig' });
    expect(sameName.status).toBe(409);
    expect(await sameName.json()).toEqual({ message: 'Someone is already called Wei' });

    const missing = code === 'ZZZZ' ? 'XXXX' : 'ZZZZ';
    expect((await post(`/${missing}/join`, { name: 'Wei', mascot: 'pig' })).status).toBe(404);
    expect((await SELF.fetch(`${API}/${missing}`)).status).toBe(404);
    expect((await SELF.fetch(`${API}/${code}`)).status).toBe(200);
  });

  it('refuses nonsense', async () => {
    for (const body of ['', 'nope', '{}', { name: 'Wei', mascot: '<script>' }, { name: 5, mascot: 'pig' }]) {
      expect((await post('', body)).status).toBe(400);
    }
  });

  it('slows down someone guessing codes', async () => {
    const statuses = [];
    for (let i = 0; i < 65; i++) {
      statuses.push((await post('/ZZZZ/join', { name: 'Guess', mascot: 'pig' }, '66.6.6.6')).status);
    }
    expect(statuses.at(0)).toBe(404);
    expect(statuses.at(-1)).toBe(429);
  });
});

describe('playing together', () => {
  it('everyone sees a tap straight away, and the last one ends the round', async () => {
    const { wei, jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    const marcus = await join(wei.code, 'Marcus');
    const marcusPhone = await Phone.connect(marcus);
    expect(await jiaHuiPhone.act({ type: 'setBet', playerId: jiaHui.playerId, bet: 500 })).toBeNull();
    await vi.waitFor(() => expect(weiPhone.notices).toContain('Jia Hui changed their bet to $5'));
    expect(jiaHuiPhone.notices).not.toContain('Jia Hui changed their bet to $5');

    expect(await jiaHuiPhone.act(tap(jiaHui.playerId, 'won', 2))).toBeNull();
    await vi.waitFor(() => {
      const balances = sessionBalances(weiPhone.latest!.room.session);
      expect(balances.get(jiaHui.playerId)).toBe(1000);
      expect(balances.get(wei.playerId)).toBe(-1000);
    });
    expect(weiPhone.latest!.room.session.rounds).toHaveLength(0);

    expect(await marcusPhone.act(tap(marcus.playerId, 'lost'))).toBeNull();
    await vi.waitFor(() => expect(weiPhone.latest!.room.session.rounds).toHaveLength(1));
    expect(weiPhone.latest!.room.session.open.id).toBe('2');
  });

  it('two people tapping the same result at once counts once', async () => {
    const { jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    await Promise.all([jiaHuiPhone.act(tap(jiaHui.playerId, 'won')), weiPhone.act(tap(jiaHui.playerId, 'won'))]);
    await vi.waitFor(() => expect(weiPhone.latest!.room.session.rounds).toHaveLength(1));
    expect(weiPhone.latest!.room.session.rounds[0]!.editedAt).toBeNull();
    expect(weiPhone.latest!.room.session.open.entries).toEqual([]);
  });

  it('refuses things that person may not do, and changes nothing', async () => {
    const { wei, jiaHuiPhone } = await startedGame();
    const marcus = await join(wei.code, 'Marcus');
    expect(await jiaHuiPhone.act(tap(marcus.playerId, 'lost'))).toBe('You can only tap your own result');
    expect(jiaHuiPhone.latest!.room.session.open.entries).toHaveLength(0);
  });

  it('hangs up on messages that make no sense', async () => {
    const { weiPhone, jiaHuiPhone } = await startedGame();
    weiPhone.send({ type: 'action', requestId: '1', action: { type: 'giveMeMoney' } });
    jiaHuiPhone.send('x'.repeat(10_000));
    await vi.waitFor(() => expect([weiPhone.closed, jiaHuiPhone.closed]).toEqual([1008, 1008]));
  });

  it('ignores strangers', async () => {
    const { code } = await createRoom();
    const guessing = await Phone.open(code);
    guessing.send({ type: 'hello', token: 'guess' });
    const silent = await Phone.open(code);
    silent.send({ type: 'action', requestId: '1', action: { type: 'startGame' } });
    await vi.waitFor(() => expect([guessing.closed, silent.closed]).toEqual([CLOSE_NOT_IN_ROOM, CLOSE_NOT_IN_ROOM]));
    expect(guessing.latest).toBeNull();
  });

  it('a removed player is disconnected and cannot come back with the old seat', async () => {
    const { jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    await weiPhone.act({ type: 'removePlayer', id: jiaHui.playerId });
    await vi.waitFor(() => expect(jiaHuiPhone.closed).toBe(CLOSE_NOT_IN_ROOM));
    const again = await Phone.open(jiaHui.code);
    again.send({ type: 'hello', token: jiaHui.token });
    await vi.waitFor(() => expect(again.closed).toBe(CLOSE_NOT_IN_ROOM));
  });
});

describe('leaving', () => {
  it('without having played gives up the seat, and the phone number with it', async () => {
    const { jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    await jiaHuiPhone.setPayNow('91234567');
    jiaHuiPhone.send({ type: 'action', requestId: 'bye', action: { type: 'leave', playerId: jiaHui.playerId } });
    await vi.waitFor(() => expect(jiaHuiPhone.closed).toBe(CLOSE_NOT_IN_ROOM));
    await vi.waitFor(() => expect(weiPhone.latest!.room.session.players).toHaveLength(1));
    const stored = await runInDurableObject(env.ROOMS.get(env.ROOMS.idFromName(jiaHui.code)), (_room, state) =>
      JSON.stringify([...state.storage.kv.list()]),
    );
    expect(stored).not.toContain('91234567');
    expect(stored).not.toContain(jiaHui.token);
  });

  it('after playing keeps the seat to come back to', async () => {
    const { jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    await jiaHuiPhone.act(tap(jiaHui.playerId, 'won'));
    expect(await jiaHuiPhone.act({ type: 'leave', playerId: jiaHui.playerId })).toBeNull();
    expect(jiaHuiPhone.closed).toBeNull();
    await vi.waitFor(() => expect(weiPhone.latest!.notice).toBe('Jia Hui left'));
    const back = await Phone.connect(jiaHui);
    expect(back.latest!.room.session.players[1]).toMatchObject({ id: jiaHui.playerId, sittingOut: true });
  });
});

describe('PayNow numbers', () => {
  it('reach only their owner and the people who owe them', async () => {
    const { jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    const marcus = await join(jiaHui.code, 'Marcus');
    const marcusPhone = await Phone.connect(marcus);
    const everything = [weiPhone, marcusPhone].map((phone) => {
      const seen: string[] = [];
      phone.onSnapshot = (snapshot) => seen.push(JSON.stringify(snapshot));
      return seen;
    });

    expect(await jiaHuiPhone.setPayNow('+65 9123 4567')).toBeNull();
    await vi.waitFor(() => expect(jiaHuiPhone.latest!.payNow).toEqual({ [jiaHui.playerId]: '91234567' }));
    await vi.waitFor(() => expect(everything.every((seen) => seen.length > 0)).toBe(true));
    // Nobody owes Jia Hui anything yet.
    expect(everything.join()).not.toContain('91234567');

    await weiPhone.act(tap(jiaHui.playerId, 'won'));
    await vi.waitFor(() => expect(weiPhone.latest!.payNow).toEqual({ [jiaHui.playerId]: '91234567' }));
    await vi.waitFor(() => expect(marcusPhone.latest!.room.session.open.entries).toHaveLength(1));
    expect(everything[1]!.join()).not.toContain('91234567');

    await jiaHuiPhone.setPayNow(null);
    await vi.waitFor(() => expect(weiPhone.latest!.payNow).toEqual({}));
  });

  it('must be Singapore mobile numbers', async () => {
    const { jiaHuiPhone } = await startedGame();
    expect(await jiaHuiPhone.setPayNow('6123 4567')).toBe('Enter a Singapore mobile number, like 9123 4567');
    expect(jiaHuiPhone.latest!.payNow).toEqual({});
  });

  it('are deleted when their owner leaves', async () => {
    const { jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    await jiaHuiPhone.setPayNow('91234567');
    await weiPhone.act({ type: 'removePlayer', id: jiaHui.playerId });
    const stored = await runInDurableObject(env.ROOMS.get(env.ROOMS.idFromName(jiaHui.code)), (_room, state) =>
      JSON.stringify([...state.storage.kv.list()]),
    );
    expect(stored).not.toContain('91234567');
  });
});

describe('bad connections', () => {
  it('shows who dropped off, and gives them their seat back', async () => {
    const { jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    jiaHuiPhone.hangUp();
    await vi.waitFor(() => expect(weiPhone.latest!.online).not.toContain(jiaHui.playerId));
    const back = await Phone.connect(jiaHui);
    expect(back.latest!.room.phase).toBe('playing');
    await vi.waitFor(() => expect(weiPhone.latest!.online).toContain(jiaHui.playerId));
  });

  it('answers heartbeats', async () => {
    const phone = await Phone.connect(await createRoom());
    phone.send(PING);
    await vi.waitFor(() => expect(phone.pongs).toBe(1));
  });

  it('the host can only be replaced once they are gone', async () => {
    const { wei, jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    expect(await jiaHuiPhone.act({ type: 'claimHost' })).toBe('Wei is still connected');
    weiPhone.hangUp();
    await vi.waitFor(() => expect(jiaHuiPhone.latest!.online).not.toContain(wei.playerId));
    expect(await jiaHuiPhone.act({ type: 'claimHost' })).toBeNull();
    expect(jiaHuiPhone.latest!.room.hostId).toBe(jiaHui.playerId);
  });

  it('survives the server putting the room to sleep mid-round', async () => {
    const { wei, jiaHui, weiPhone, jiaHuiPhone } = await startedGame();
    const marcus = await join(wei.code, 'Marcus');
    await jiaHuiPhone.act(tap(jiaHui.playerId, 'won'));
    await evictDurableObject(env.ROOMS.getByName(wei.code));
    // Same sockets, no reconnecting: the phones never notice.
    expect(await weiPhone.act(tap(marcus.playerId, 'lost'))).toBeNull();
    await vi.waitFor(() => expect(jiaHuiPhone.latest!.room.session.rounds).toHaveLength(1));
  });
});

describe('cleaning up', () => {
  it('drops rooms saved by an older version, phone numbers included', async () => {
    const { code } = await createRoom();
    const room = env.ROOMS.getByName(code);
    await runInDurableObject(room, (_instance, state) => {
      state.storage.kv.put('room', { version: 1 });
      state.storage.kv.put('payNow', { someone: '91234567' });
    });
    await evictDurableObject(room);
    expect((await SELF.fetch(`${API}/${code}`)).status).toBe(404);
    await runInDurableObject(room, (_instance, state) => {
      expect(JSON.stringify([...state.storage.kv.list()])).not.toContain('91234567');
    });
  });

  it('forgets the room a day after the last activity', async () => {
    const { wei, weiPhone } = await startedGame();
    const room = env.ROOMS.getByName(wei.code);

    // Too early: still there.
    await runDurableObjectAlarm(room);
    expect((await SELF.fetch(`${API}/${wei.code}`)).status).toBe(200);

    await runInDurableObject(room, async (instance, state) => {
      const later = Date.now() + ROOM_LIFETIME + 1;
      const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
      await instance.alarm();
      clock.mockRestore();
      expect([...state.storage.kv.list()]).toEqual([]);
    });
    await vi.waitFor(() => expect(weiPhone.closed).toBe(CLOSE_ROOM_GONE));
    expect((await SELF.fetch(`${API}/${wei.code}`)).status).toBe(404);

    const late = await Phone.open(wei.code);
    await vi.waitFor(() => expect(late.closed).toBe(CLOSE_ROOM_GONE));
  });
});
