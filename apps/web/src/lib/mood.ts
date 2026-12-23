import { bankerAmount, entryAmount, type PlayerId, type Round, type Session } from '@whochng/core';
import { moodFor, type Mood } from '../characters';

/** How someone looks right now: this round's result if they have one, or still sulking about the last one. */
export function moodOf(session: Session, playerId: PlayerId): Mood {
  const { open, bankerId, rounds } = session;
  const now = open.entries.length > 0 && bankerId ? resultIn({ bankerId, entries: open.entries }, playerId) : undefined;
  const last = rounds.at(-1);
  return moodFor(now ?? (last && resultIn(last.round, playerId)));
}

/** undefined if they weren't in it. */
function resultIn(round: Round, playerId: PlayerId): number | undefined {
  if (round.bankerId === playerId) return bankerAmount(round);
  const entry = round.entries.find((e) => e.playerId === playerId);
  return entry && entryAmount(entry);
}
