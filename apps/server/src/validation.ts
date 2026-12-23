/**
 * Everything a phone sends is checked against these schemas before the room sees it.
 * They only check the shape; whether an action is allowed is decided in @whochng/core.
 */
import type { BlackjackRules, ClientMessage, Hand, JoinRequest, RoomAction, RoundEntry } from '@whochng/core';
import { z } from 'zod';

const id = z.string().min(1).max(64);
const name = z.string().max(100);
const mascot = z.string().regex(/^[a-z]{1,32}$/);
const cents = z.int();
const multiplier = z.strictObject({ enabled: z.boolean(), multiplier: z.int() });

const hand = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('total'), total: z.int() }),
  z.object({
    kind: z.enum(['normal', 'bust', 'run', 'triple7', 'banBan', 'banLuck', 'fiveCard21', 'fiveCard']),
  }),
]) satisfies z.ZodType<Hand>;

const entries = z.array(z.object({ playerId: id, bet: cents, hand })).max(12) satisfies z.ZodType<RoundEntry[]>;

const rules = z.strictObject({
  specials: z.strictObject({
    triple7: multiplier,
    banBan: multiplier,
    banLuck: multiplier,
    fiveCard21: multiplier,
    fiveCard: multiplier,
  }),
  playerCanRun: z.boolean(),
  bankerCanRun: z.boolean(),
  minStand: z.int(),
  allowStandUnderMin: z.boolean(),
  minBet: cents,
  maxBet: cents.nullable(),
}) satisfies z.ZodType<BlackjackRules>;

const action = z.discriminatedUnion('type', [
  z.object({ type: z.enum(['startGame', 'lockBets', 'unlockBets', 'claimHost', 'passBank']) }),
  z.object({ type: z.enum(['setHost', 'setBanker']), playerId: id }),
  z.object({ type: z.literal('updatePlayer'), id, name: name.exactOptional(), mascot: mascot.exactOptional() }),
  z.object({ type: z.literal('removePlayer'), id }),
  z.object({ type: z.literal('setBet'), playerId: id, bet: cents }),
  z.object({ type: z.literal('setSittingOut'), playerId: id, sittingOut: z.boolean() }),
  z.object({ type: z.literal('setRules'), rules }),
  z.object({
    type: z.literal('setSettings'),
    settings: z.object({ autoRotateEvery: z.int().nullable() }),
  }),
  z.object({ type: z.enum(['recordRound', 'editRound']), id, at: z.number(), bankerHand: hand, entries }),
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
