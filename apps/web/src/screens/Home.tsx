import { useState } from 'react';
import type { Session } from '@whochng/core';
import { LiveCharacter } from '../characters';
import { usePageColor } from '../lib/usePageColor';
import { Avatar, Button, ConfirmSheet, Screen } from '../ui';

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
  usePageColor('#7cc7e8');
  const [confirmNew, setConfirmNew] = useState(false);
  const hasGame = session !== null && session.players.length > 0;

  return (
    <Screen className="overflow-hidden">
      <Crowd />

      <div className="safe-bottom relative -mx-4 border-t-4 border-ink bg-win px-4 pt-3.5">
        <p className="mb-3 text-center text-lg leading-snug font-bold text-balance">
          Keep score with your kakis, and know who pays whom.
        </p>
        <div className="grid grid-cols-1 gap-3.5">
          {roomCodes.map((code) => (
            <Button key={code} variant="secondary" block onClick={() => onOpenRoom(code)}>
              Back to room {code}
            </Button>
          ))}
          <Button block className="min-h-15 text-2xl" onClick={onCreateRoom}>
            Create a room
          </Button>
          <Button variant="secondary" block className="min-h-15 text-2xl" onClick={onJoinRoom}>
            Join with a code
          </Button>
        </div>
        <div className="mt-2 grid justify-items-center">
          {hasGame && (
            <Button variant="quiet" small onClick={onContinue}>
              <span className="flex -space-x-3" aria-hidden>
                {session.players.slice(0, 3).map((p) => (
                  <Avatar key={p.id} mascot={p.mascot} size="sm" />
                ))}
              </span>
              Continue one-phone game
            </Button>
          )}
          <Button variant="quiet" small onClick={() => (hasGame ? setConfirmNew(true) : onNewGame())}>
            {hasGame ? 'New one-phone game' : 'Play on one phone instead'}
          </Button>
        </div>
        <p className="py-1 text-center text-xs text-balance">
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
    </Screen>
  );
}

/** The name of the game, held up by a cat whose arm reaches over it. The taller the phone, the bigger the cat. */
function Crowd() {
  return (
    <div className="flex flex-1 flex-col items-center justify-end [--cat:clamp(min(38vw,9.25rem),48dvh-10.7rem,16.5rem)]">
      <h1 className="relative z-3 mb-[max(calc(var(--cat)*0.6-5rem),calc(7rem-var(--cat)*0.513))] rotate-[-3deg] font-display text-[clamp(3.5rem,19vw,5.25rem)] leading-none">
        <span className="outlined text-sun" data-text="WhoChng?">
          WhoChng?
        </span>
      </h1>
      <div aria-hidden className="relative h-[calc(var(--cat)*1.133)] w-[min(100vw,26rem)]">
        <LiveCharacter mascot="uncle" pose="win" className="absolute bottom-[calc(var(--cat)*0.62)] left-2 w-[27%]" />
        <LiveCharacter mascot="cracker" className="absolute right-2 bottom-[calc(var(--cat)*0.62)] w-[27%]" />
        <LiveCharacter mascot="cat" pose="long" className="absolute inset-x-0 bottom-0 z-1 mx-auto w-(--cat)" />
        <LiveCharacter mascot="auntie" className="absolute bottom-0 left-1 z-2 w-[31%]" />
        <LiveCharacter mascot="goat" className="absolute right-1 bottom-0 z-2 w-[31%]" />
      </div>
    </div>
  );
}
