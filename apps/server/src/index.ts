/**
 * The front door. Serves the web app (as static assets) and routes /api requests
 * to the Durable Object for the right room.
 *
 *   POST /api/rooms              create a room and take the first seat
 *   GET  /api/rooms/:code        does this room exist?
 *   POST /api/rooms/:code/join   take a seat
 *   GET  /api/rooms/:code/live   WebSocket
 */
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH, normalizeRoomCode } from '@whochng/core';
import type { JoinResult, RoomObject } from './room-object';
import { parseJoinRequest } from './validation';

export { RoomObject } from './room-object';

export default {
  async fetch(request, env): Promise<Response> {
    const [, api, rooms, rawCode, verb] = new URL(request.url).pathname.split('/');
    if (api !== 'api' || rooms !== 'rooms') return problem(404, 'Not found');
    const address = request.headers.get('CF-Connecting-IP') ?? 'local';

    if (rawCode === undefined) {
      if (request.method !== 'POST') return problem(405, 'Use POST');
      if (!(await env.CREATE_LIMIT.limit({ key: address })).success) return tooFast();
      return createRoom(request, env);
    }

    const code = normalizeRoomCode(rawCode);
    if (!code) return problem(404, "That doesn't look like a room code");
    const room = roomFor(env, code);

    if (verb === undefined && request.method === 'GET') {
      if (!(await env.JOIN_LIMIT.limit({ key: address })).success) return tooFast();
      const preview = await room.preview();
      return preview ? Response.json(preview) : problem(404, "That room doesn't exist. Check the code?");
    }
    if (verb === 'join' && request.method === 'POST') {
      if (!(await env.JOIN_LIMIT.limit({ key: address })).success) return tooFast();
      const player = parseJoinRequest(await request.text());
      return player ? respond(await room.join(player)) : problem(400, 'Name or mascot missing');
    }
    if (verb === 'live' && request.headers.get('Upgrade') === 'websocket') {
      return room.fetch(request);
    }
    return problem(404, 'Not found');
  },
} satisfies ExportedHandler<Env>;

async function createRoom(request: Request, env: Env): Promise<Response> {
  const host = parseJoinRequest(await request.text());
  if (!host) return problem(400, 'Name or mascot missing');
  // 160,000 codes and rooms last a day, so a clash is rare. Try a few times anyway.
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomCode();
    const result = await roomFor(env, code).create(code, host);
    if (result) return respond(result);
  }
  return problem(503, 'Could not find a free room code. Try again.');
}

function roomFor(env: Env, code: string): DurableObjectStub<RoomObject> {
  return env.ROOMS.getByName(code, { locationHint: 'apac' });
}

function randomCode(): string {
  const random = crypto.getRandomValues(new Uint32Array(ROOM_CODE_LENGTH));
  return [...random].map((n) => ROOM_CODE_ALPHABET[n % ROOM_CODE_ALPHABET.length]).join('');
}

function respond(result: JoinResult): Response {
  return result.ok ? Response.json(result.seat, { status: 201 }) : problem(result.status, result.message);
}

function problem(status: number, message: string): Response {
  return Response.json({ message }, { status });
}

function tooFast(): Response {
  return problem(429, 'Too many tries. Wait a minute and try again.');
}
