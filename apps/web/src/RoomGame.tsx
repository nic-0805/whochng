import { useEffect, useMemo, useRef, useState } from 'react';
import { accessFor } from '@whochng/core';
import type { Navigate } from './App';
import { GameScreens, type GameView } from './GameScreens';
import type { Game, RoomInfo } from './lib/game';
import { savedSeat } from './lib/rooms';
import { useRoom } from './lib/useRoom';
import { Lobby } from './screens/Lobby';

/** A game in a room: connects this phone, then shows the lobby or the game. */
export function RoomGame({
  code,
  view,
  navigate,
  onToast,
  onLost,
}: {
  code: string;
  view: GameView;
  navigate: Navigate;
  onToast: (message: string) => void;
  /** The seat is no longer valid: removed by the host, or the room expired. */
  onLost: (message: string) => void;
}) {
  const [seat] = useState(() => savedSeat(code)!);
  const { state, connection } = useRoom(seat, onToast);
  const { status, room, online, payNow } = state;
  const me = seat.playerId;
  const base = `r/${code}/`;

  const lost = useRef(onLost);
  useEffect(() => {
    lost.current = onLost;
  });
  useEffect(() => {
    if (status === 'removed') lost.current(`You're no longer in room ${code}`);
    if (status === 'gone') lost.current(`Room ${code} has expired`);
  }, [status, code]);

  const game = useMemo<(Game & { room: RoomInfo }) | null>(() => {
    if (!room || !connection) return null;
    const { act, setPayNow } = connection;
    return {
      session: room.session,
      access: accessFor(room, me),
      // Only ever your own number; the server doesn't take anyone else's.
      payNow: { numbers: payNow, save: (_me, mobile) => setPayNow(mobile) },
      // Players are added by joining, never from another phone.
      dispatch: (action) => (action.type === 'addPlayer' ? Promise.resolve('Ask them to join') : act(action)),
      room: { code: room.code, hostId: room.hostId, phase: room.phase, online, act },
    };
  }, [room, online, payNow, me, connection]);

  if (!game) {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center text-cream">
        <div>
          <p className="font-display text-2xl font-bold">Joining room {code}…</p>
          <button type="button" className="mt-4 text-sm text-cream/70 underline" onClick={() => navigate('')}>
            Back to home
          </button>
        </div>
      </main>
    );
  }

  return (
    <>
      {view.name === 'players' || game.room.phase === 'lobby' ? (
        <Lobby
          game={game}
          room={game.room}
          onDone={() => navigate(`${base}table`, { replace: true })}
          onBack={() => navigate(game.room.phase === 'lobby' ? '' : `${base}table`, { replace: true })}
          onToast={onToast}
        />
      ) : (
        <GameScreens game={game} view={view} base={base} navigate={navigate} onToast={onToast} onEndGame={null} />
      )}
      {status !== 'live' && (
        <p
          role="status"
          className="fixed inset-x-0 top-0 z-30 bg-ink py-1.5 text-center text-sm font-semibold text-cream"
        >
          Reconnecting…
        </p>
      )}
    </>
  );
}
