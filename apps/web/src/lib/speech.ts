/** When a character has something to say, and which line it is. */
import { useEffect, useRef, useState } from 'react';
import { isMidRound, waitingFor, type PlayerId, type Session } from '@whochng/core';
import { characterFor } from '../characters';
import { LINES, SPECIAL_LINES } from '../characters/lines';
import { resultIn } from './mood';

export type Occasion = 'win' | 'lose' | keyof typeof SPECIAL_LINES;

/** After an ordinary hand they only talk now and then, or nobody would listen after ten rounds. */
const CHATTY = 1 / 3;
const JACKPOT = 7;
const LONG_STREAK = 4;

/** Let them land first. */
const BREATH = 700;
const SPEAKING = 3_000;
/** The banker may still be thinking, so don't rush anybody. */
const PATIENCE = 6_000;

/** What just happened to someone that's worth talking about, if anything. */
export function occasionFor(before: Session, now: Session, id: PlayerId): Occasion | null {
  if (now.bankerId === id && before.bankerId !== id) return 'bank';
  // Only the round that's being played. Fixing an old one is no time for jokes.
  const roundId = before.open.id;
  const amount = finalResult(now, roundId, id);
  if (!amount || amount === finalResult(before, roundId, id)) return null;
  if (amount < 0) return losingStreak(now, id) % LONG_STREAK === 0 ? 'losingStreak' : 'lose';
  const entries = now.rounds.find((r) => r.id === roundId)?.round.entries ?? now.open.entries;
  const times = entries.find((e) => e.playerId === id)?.times ?? 1;
  return times >= JACKPOT ? 'jackpot' : 'win';
}

/** What someone made in a round. The banker's isn't final until the last person is in. */
function finalResult(session: Session, roundId: string, id: PlayerId): number | undefined {
  const recorded = session.rounds.find((r) => r.id === roundId);
  if (recorded) return resultIn(recorded.round, id);
  if (session.open.id !== roundId || !session.bankerId || session.bankerId === id) return undefined;
  return resultIn({ bankerId: session.bankerId, entries: session.open.entries }, id);
}

/** How many rounds in a row they've lost, up to now. Rounds they weren't in don't count. */
function losingStreak(session: Session, id: PlayerId): number {
  const results = [
    ...session.rounds.map((r) => finalResult(session, r.id, id)),
    finalResult(session, session.open.id, id),
  ];
  let streak = 0;
  for (const amount of results) if (amount !== undefined) streak = amount < 0 ? streak + 1 : 0;
  return streak;
}

/** Any of the lines that haven't been used for the longest time, so none comes back before the rest had a turn. */
export function pickLine(lines: string[], said: string[], random: () => number): string {
  const oldest = Math.min(...lines.map((line) => said.lastIndexOf(line)));
  const choices = lines.filter((line) => said.lastIndexOf(line) === oldest);
  return choices[Math.floor(random() * choices.length)]!;
}

/** Everything said on this phone since it was opened. */
const said: string[] = [];

function lineFor(occasion: Occasion, mascot: string): string | null {
  const ordinary = occasion === 'win' || occasion === 'lose';
  if (ordinary && Math.random() >= CHATTY) return null;
  const line = pickLine(
    ordinary ? LINES[characterFor(mascot).id][occasion] : SPECIAL_LINES[occasion],
    said,
    Math.random,
  );
  said.push(line);
  return line;
}

/** What someone is saying right now, or null. */
export function useSpeech(session: Session, id: PlayerId | null): string | null {
  const [speech, setSpeech] = useState<{ line: string } | null>(null);
  const [heard, setHeard] = useState<string | null>(null);
  const mascot = session.players.find((p) => p.id === id)?.mascot;

  const say = useRef((_: Occasion) => {});
  useEffect(() => {
    say.current = (occasion) => {
      const line = mascot === undefined ? null : lineFor(occasion, mascot);
      if (line) setSpeech({ line });
    };
  });

  const seen = useRef(session);
  useEffect(() => {
    const before = seen.current;
    seen.current = session;
    const occasion = id === null || before === session ? null : occasionFor(before, session, id);
    if (occasion) say.current(occasion);
  }, [session, id]);

  const waiting = waitingFor(session);
  const isLast = isMidRound(session) && waiting.length === 1 && waiting[0]!.id === id;
  useEffect(() => {
    if (!isLast) return;
    const timer = setTimeout(() => say.current('waiting'), PATIENCE);
    return () => clearTimeout(timer);
  }, [isLast, session.open.id]);

  useEffect(() => {
    if (!speech) return;
    const start = setTimeout(() => setHeard(speech.line), BREATH);
    const stop = setTimeout(() => setHeard(null), BREATH + SPEAKING);
    return () => {
      clearTimeout(start);
      clearTimeout(stop);
    };
  }, [speech]);
  return heard;
}
