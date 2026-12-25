import { useEffect, useMemo, useRef, useState } from 'react';
import { accessFor } from '@whochng/core';
import type { Navigate } from './App';
import { GameScreens, type GameView } from './GameScreens';
import type { Game, RoomInfo } from './lib/game';
import { savedSeat } from './lib/rooms';
import { useRoom } from './lib/useRoom';
import { Lobby } from './screens/Lobby';
import { TextButton } from './ui';

/** How long to wait for the room to hear that someone's leaving. */
const LEAVE_LIMIT = 3_000;
const after = (ms: number) => new Promise<string>((resolve) => setTimeout(() => resolve('No answer'), ms));
const leftMessage = (code: string) => `You left room ${code}`;

/** A game in a room: connects this phone, then shows the lobby or the game. */
export function RoomGame({
  code,
  view,
  navigate,
  onToast,
  onLost,
  onLeft,
}: {
  code: string;
  view: GameView;
  navigate: Navigate;
  onToast: (message: string) => void;
  /** The seat is no longer valid: removed by the host, or the room expired. */
  onLost: (message: string) => void;
  /** Left by choice. They may still have a seat to come back to. */
  onLeft: (message: string) => void;
}) {
  const [seat] = useState(() => savedSeat(code)!);
  const { state, connection } = useRoom(seat, onToast);
  const { status, room, online, payNow } = state;
  const me = seat.playerId;
  const base = `r/${code}/`;

  const exits = useRef({ onLost, onLeft });
  useEffect(() => {
    exits.current = { onLost, onLeft };
  });
  const leaving = useRef(false);
  useEffect(() => {
    if (status === 'removed')
      exits.current.onLost(leaving.current ? leftMessage(code) : `You're no longer in room ${code}`);
    if (status === 'gone') exits.current.onLost(`Room ${code} has expired`);
  }, [status, code]);

  const game = useMemo<(Game & { room: RoomInfo }) | null>(() => {
    if (!room || !connection) return null;
    const { act, setPayNow } = connection;
    const leave = async () => {
      leaving.current = true;
      const problem = await Promise.race([act({ type: 'leave', playerId: me }), after(LEAVE_LIMIT)]);
      // No longer in the room at all: that's dealt with above.
      if (connection.getState().status === 'removed') return;
      // Nobody is kept in a room by a bad connection.
      exits.current.onLeft(problem ? 'You left, but the table may not know: no connection' : leftMessage(code));
    };
    return {
      session: room.session,
      access: accessFor(room, me),
      // Only ever your own number; the server doesn't take anyone else's.
      payNow: { numbers: payNow, save: (_me, mobile) => setPayNow(mobile) },
      // Players are added by joining, never from another phone.
      dispatch: (action) => (action.type === 'addPlayer' ? Promise.resolve('Ask them to join') : act(action)),
      room: { code: room.code, hostId: room.hostId, phase: room.phase, online, act, leave },
    };
  }, [room, online, payNow, me, connection, code]);

  if (!game) {
    return (
      <main className="grid min-h-dvh place-items-center px-6 text-center">
        <div>
          <p className="font-display text-3xl">Joining room {code}…</p>
          <TextButton className="mt-3" onClick={() => navigate('')}>
            Back to home
          </TextButton>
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
        <p role="status" className="fixed inset-x-0 top-0 z-30 bg-ink py-1.5 text-center text-sm font-bold text-cream">
          Reconnecting…
        </p>
      )}
    </>
  );
}
