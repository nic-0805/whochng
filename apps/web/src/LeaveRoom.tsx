import { useState } from 'react';
import { formatCents, isMidRound, nextBanker, sessionBalances, waitingFor } from '@whochng/core';
import type { Game, RoomInfo } from './lib/game';
import { ConfirmSheet } from './ui';

/** The way out: a small door in the corner of every page of a room but the awards. */
export function LeaveRoom({ game, room }: { game: Game; room: RoomInfo }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="Leave room"
        onClick={() => setAsking(true)}
        className="-mr-2 grid size-10 shrink-0 place-items-center"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12.5 3.4 L4.6 3 L4 20.6 L12.8 21" />
          <path d="M9.5 12.2 L20.6 11.8 M16.4 7.4 L20.8 11.8 L16.7 16.4" />
        </svg>
      </button>
      <ConfirmSheet
        open={asking}
        title="Leave the room?"
        body={whatHappens(game)}
        confirmLabel="Leave"
        onConfirm={() => void room.leave()}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

/** Only what matters to this person right now. */
function whatHappens({ session, access: { meId, isBanker } }: Game): string {
  const played = [...session.rounds.map((r) => r.round), { bankerId: session.bankerId, entries: session.open.entries }]
    .filter((round) => round.entries.length > 0)
    .some((round) => round.bankerId === meId || round.entries.some((e) => e.playerId === meId));
  const total = formatCents(sessionBalances(session).get(meId!) ?? 0, { signed: true });
  const lines = [
    played ? `Your ${total} stays in the tally, and you can come back any time.` : 'You can join again with the code.',
  ];
  const next = isBanker ? nextBanker(session) : null;
  if (next) lines.push(`${next.name} gets the bank${isMidRound(session) ? ' after this round' : ''}.`);
  if (isMidRound(session) && waitingFor(session).some((p) => p.id === meId)) {
    lines.push("You haven't tapped your result for this round yet.");
  }
  return lines.join(' ');
}
