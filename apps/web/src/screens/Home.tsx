import { useState } from 'react';
import type { Session } from '@whochng/core';
import { Avatar, Button, ConfirmSheet } from '../ui';

export function Home({
  session,
  roomCodes,
  onOpenRoom,
  onCreateRoom,
  onJoinRoom,
  onContinue,
  onNewGame,
}: {
  session: Session | null;
  /** Rooms this phone has a seat in, newest first. */
  roomCodes: string[];
  onOpenRoom: (code: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
  onContinue: () => void;
  onNewGame: () => void;
}) {
  const [confirmNew, setConfirmNew] = useState(false);
  const hasGame = session !== null && session.players.length > 0;

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pt-[max(2.5rem,env(safe-area-inset-top))] pb-8 text-cream">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="relative mb-6 grid size-32 rotate-45 place-items-center rounded-3xl border-4 border-gold bg-imperial-dark shadow-[0_10px_0_rgb(0_0_0/0.25)]">
          <span className="-rotate-45 font-han text-7xl font-bold text-gold">發</span>
        </div>
        <h1 className="font-display text-6xl font-extrabold tracking-tight">
          WhoChng<span className="text-gold">?</span>
        </h1>
        <p className="mt-3 max-w-xs text-lg text-cream/85">
          Track every round with your kakis. Settle up properly. No more calculator maths.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {roomCodes.map((code) => (
          <Button key={code} variant="secondary" block onClick={() => onOpenRoom(code)}>
            Back to room {code}
          </Button>
        ))}
        <Button variant="gold" block className="min-h-14 text-xl" onClick={onCreateRoom}>
          Create a room
        </Button>
        <Button variant="gold" block className="min-h-14 text-xl" onClick={onJoinRoom}>
          Join with a code
        </Button>
        <div className="mt-2 grid grid-cols-1 gap-1 border-t border-white/15 pt-3">
          {hasGame && (
            <Button variant="onRed" block onClick={onContinue} className="justify-between text-base">
              <span className="flex -space-x-2">
                {session.players.slice(0, 4).map((p) => (
                  <Avatar key={p.id} mascot={p.mascot} size="sm" />
                ))}
              </span>
              <span>
                Continue one-phone game · {session.rounds.length} {session.rounds.length === 1 ? 'round' : 'rounds'}
              </span>
            </Button>
          )}
          <Button
            variant="onRed"
            block
            className="text-base"
            onClick={() => (hasGame ? setConfirmNew(true) : onNewGame())}
          >
            {hasGame ? 'New one-phone game' : 'Play on one phone instead'}
          </Button>
        </div>
        <p className="mt-4 text-center text-xs text-cream/60">
          WhoChng is a scorekeeper for friendly games. It does not handle money.
        </p>
      </div>

      <ConfirmSheet
        open={confirmNew}
        title="Start a new game?"
        body="This ends the game saved on this phone. Settle up first if you haven't!"
        confirmLabel="New game"
        danger
        onConfirm={onNewGame}
        onClose={() => setConfirmNew(false)}
      />
    </main>
  );
}
