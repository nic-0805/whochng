/**
 * Everything a phone sends is checked against these schemas before the room sees it.
 * They only check the shape; whether an action is allowed is decided in @whochng/core.
 */
import type { ClientMessage, HouseRules, JoinRequest, ResultInput, RoomAction } from '@whochng/core';
import { z } from 'zod';

const id = z.string().min(1).max(64);
const name = z.string().max(100);
const mascot = z.string().regex(/^[a-z]{1,32}$/);
const cents = z.int();
const multiplier = z.strictObject({ enabled: z.boolean(), multiplier: z.int() });

const results = z
  .array(
    z.object({
      playerId: id,
      outcome: z.enum(['won', 'lost', 'draw']),
      times: z.int(),
      bet: cents.exactOptional(),
    }),
  )
  .max(12) satisfies z.ZodType<ResultInput[]>;

const rules = z.strictObject({
  specials: z.strictObject({
    triple7: multiplier,
    banBan: multiplier,
    banLuck: multiplier,
    fiveCard21: multiplier,
    fiveCard: multiplier,
  }),
  minBet: cents,
  maxBet: cents.nullable(),
}) satisfies z.ZodType<HouseRules>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['startGame', 'claimHost', 'passBank']) }),
  z.object({ type: z.enum(['setHost', 'setBanker']), playerId: id }),
  z.object({ type: z.literal('updatePlayer'), id, name: name.exactOptional(), mascot: mascot.exactOptional() }),
  z.object({ type: z.literal('removePlayer'), id }),
  z.object({ type: z.literal('leave'), playerId: id }),
  z.object({ type: z.literal('setBet'), playerId: id, bet: cents }),
  z.object({ type: z.literal('setSittingOut'), playerId: id, sittingOut: z.boolean() }),
  z.object({ type: z.literal('setRules'), rules }),
  z.object({
    type: z.literal('setSettings'),
    settings: z.object({ autoRotateEvery: z.int().nullable() }),
  }),
  z.object({ type: z.literal('setResults'), roundId: id, results, onlyMissing: z.boolean().exactOptional() }),
  z.object({ type: z.literal('clearResult'), roundId: id, playerId: id }),
  z.object({ type: z.enum(['deleteRound', 'clearFlags']), id }),
  z.object({ type: z.literal('flagRound'), id, playerId: id, flagged: z.boolean() }),
]) satisfies z.ZodType<RoomAction>;

const clientMessage = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hello'), token: z.string().max(64) }),
  z.object({ type: z.literal('action'), requestId: id, action }),
  z.object({ type: z.literal('setPayNow'), requestId: id, mobile: z.string().max(20).nullable() }),
]) satisfies z.ZodType<ClientMessage>;

const joinRequest = z.object({ name, mascot }) satisfies z.ZodType<JoinRequest>;

/** Largest message worth reading: a full table's round is about 1.5 KB. */
const MAX_LENGTH = 8 * 1024;

function parse<T>(schema: z.ZodType<T>, text: string): T | null {
  if (text.length > MAX_LENGTH) return null;
  try {
    return schema.safeParse(JSON.parse(text)).data ?? null;
  } catch {
    return null;
  }
}

export const parseClientMessage = (text: string): ClientMessage | null => parse(clientMessage, text);
export const parseJoinRequest = (text: string): JoinRequest | null => parse(joinRequest, text);
