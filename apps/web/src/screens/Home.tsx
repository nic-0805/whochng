import { useState } from 'react';
import type { Session } from '@whochng/core';
import { Avatar, Button, ConfirmSheet } from '../ui';

export function Home({
  session,
  onContinue,
  onNewGame,
}: {
  session: Session | null;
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
        {hasGame && (
          <Button variant="gold" block onClick={onContinue} className="min-h-16 justify-between">
            <span className="flex -space-x-2">
              {session.players.slice(0, 4).map((p) => (
                <Avatar key={p.id} mascot={p.mascot} size="sm" />
              ))}
            </span>
            <span className="text-right leading-tight">
              Continue game
              <span className="block text-sm font-semibold opacity-75">
                {session.rounds.length} {session.rounds.length === 1 ? 'round' : 'rounds'} · {session.players.length} players
              </span>
            </span>
          </Button>
        )}
        <Button
          variant={hasGame ? 'secondary' : 'gold'}
          block
          onClick={() => (hasGame ? setConfirmNew(true) : onNewGame())}
        >
          New game on this phone
        </Button>
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" disabled className="flex-col gap-0 text-base">
            Create room
            <span className="text-xs font-semibold text-ink-soft">coming soon</span>
          </Button>
          <Button variant="secondary" disabled className="flex-col gap-0 text-base">
            Join room
            <span className="text-xs font-semibold text-ink-soft">coming soon</span>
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
