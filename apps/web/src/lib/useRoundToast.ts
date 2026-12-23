import { useEffect, useRef } from 'react';
import { bankerAmount, entryAmount, formatCents, type PlayerId, type Session } from '@whochng/core';

/** Say how it went when a round ends: your own result, or the banker's on a shared phone. */
export function useRoundToast(session: Session, me: PlayerId | null, onToast: (message: string) => void): void {
  const watched = useRef(session.open.id);
  useEffect(() => {
    const latest = session.rounds.at(-1);
    // Only a round that was open a moment ago; not one we find on arrival or after a delete.
    const ended = latest !== undefined && latest.id === watched.current;
    watched.current = session.open.id;
    if (!ended) return;

    const { round, number } = latest;
    const mine = round.entries.find((e) => e.playerId === me);
    const banked = me === null || round.bankerId === me;
    if (!mine && !banked) return;
    const amount = mine ? entryAmount(mine) : bankerAmount(round);
    const who = me === null ? (session.players.find((p) => p.id === round.bankerId)?.name ?? 'Banker') : 'You';
    const result =
      amount === 0
        ? who === 'You'
          ? 'No change for you'
          : `No change for ${who}`
        : `${who} ${amount > 0 ? 'won' : 'lost'} ${formatCents(Math.abs(amount))}`;
    onToast(`Round ${number} · ${result}`);
  }, [session, me, onToast]);
}
