import { bankerAmount, entryAmount, type PlayerId, type Round, type Session } from '@whochng/core';
import { moodFor, type Mood } from '../characters';

export interface Feeling {
  mood: Mood;
  /** Changes when something happened to them: a new result, or an old one that turned out different. */
  moment: string;
}

/** How someone looks right now: this round's result if they have one, or still sulking about the last one. */
export function feelingOf(session: Session, playerId: PlayerId): Feeling {
  const { open, bankerId, rounds } = session;
  if (open.entries.length > 0 && bankerId) {
    const now = resultIn({ bankerId, entries: open.entries }, playerId);
    if (now !== undefined) return feeling(open.id, now);
  }
  // The open round's id becomes the recorded round's, so a round ending is not a new moment.
  const last = rounds.at(-1);
  return feeling(last?.id, last && resultIn(last.round, playerId));
}

function feeling(roundId: string | undefined, amount: number | undefined): Feeling {
  const mood = moodFor(amount);
  return { mood, moment: roundId === undefined || amount === undefined ? '' : `${roundId} ${mood}` };
}

/** What someone made in a round, or undefined if they weren't in it. */
export function resultIn(round: Round, playerId: PlayerId): number | undefined {
  if (round.bankerId === playerId) return bankerAmount(round);
  const entry = round.entries.find((e) => e.playerId === playerId);
  return entry && entryAmount(entry);
}
