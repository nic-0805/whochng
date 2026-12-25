import { useCallback, useEffect, useState } from 'react';
import { hasResults, normalizeRoomCode } from '@whochng/core';
import { GameScreens, type GameView } from './GameScreens';
import { RoomGame } from './RoomGame';
import { forgetSeat, savedSeat, savedSeats } from './lib/rooms';
import { useLocalGame } from './lib/useLocalGame';
import { Home } from './screens/Home';
import { CreateRoom, JoinRoom } from './screens/JoinRoom';
import { Players } from './screens/Players';
import { Toast } from './ui';

/**
 *   #/                       home
 *   #/create, #/join         start or join a room
 *   #/r/BCDF[/view]          a room (this is what invite links open)
 *   #/<view>                 the game on this phone
 */
type Route =
  | { name: 'home' }
  | { name: 'create' }
  | { name: 'join' }
  | { name: 'room'; code: string; view: GameView }
  | { name: 'local'; view: GameView };

function parseView([first]: string[]): GameView | null {
  switch (first) {
    case 'players':
    case 'table':
    case 'history':
    case 'settle':
    case 'awards':
      return { name: first };
    default:
      return null;
  }
}

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#?\/?/, '').split('/');
  if (parts[0] === 'create' || parts[0] === 'join') return { name: parts[0] };
  if (parts[0] === 'r') {
    const code = normalizeRoomCode(parts[1] ?? '');
    return code ? { name: 'room', code, view: parseView(parts.slice(2)) ?? { name: 'table' } } : { name: 'join' };
  }
  const view = parseView(parts);
  return view ? { name: 'local', view } : { name: 'home' };
}

export type Navigate = (to: string, options?: { replace?: boolean }) => void;

/** Hash routes keep the phone's back gesture working. */
function useHashRoute(): { route: Route; navigate: Navigate } {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = useCallback<Navigate>((to, options = {}) => {
    if (options.replace) location.replace(`#/${to}`);
    else location.hash = `/${to}`;
  }, []);
  return { route, navigate };
}

export function App() {
  const { route, navigate } = useHashRoute();
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);
  const local = useLocalGame();
  const session = local.game?.session ?? null;
  const localReady = session !== null && session.players.length >= 2;

  // A link to a local game that isn't there (or isn't set up yet) goes somewhere sensible.
  const wantsLocal = route.name === 'local';
  const localView = wantsLocal ? route.view.name : null;
  useEffect(() => {
    if (!wantsLocal) return;
    if (!session) navigate('', { replace: true });
    else if (!localReady && localView !== 'players') navigate('players', { replace: true });
  }, [wantsLocal, localView, session, localReady, navigate]);

  const screen = () => {
    if (route.name === 'create') {
      return <CreateRoom onSeated={(code) => navigate(`r/${code}`, { replace: true })} onBack={() => navigate('')} />;
    }
    if (route.name === 'join' || (route.name === 'room' && !savedSeat(route.code))) {
      return (
        <JoinRoom
          code={route.name === 'room' ? route.code : null}
          onCode={(code) => navigate(`r/${code}`)}
          onSeated={(code) => navigate(`r/${code}/table`, { replace: true })}
          onBack={() => navigate('')}
        />
      );
    }
    if (route.name === 'room') {
      return (
        <RoomGame
          key={route.code}
          code={route.code}
          view={route.view}
          navigate={navigate}
          onToast={setToast}
          onLost={(message) => {
            forgetSeat(route.code);
            setToast(message);
            navigate('', { replace: true });
          }}
          onLeft={(message) => {
            setToast(message);
            navigate('', { replace: true });
          }}
        />
      );
    }
    if (route.name === 'local' && local.game) {
      if (route.view.name === 'players' || !localReady) {
        return (
          <Players
            game={local.game}
            onDone={() => navigate('table', { replace: true })}
            onBack={() => navigate(hasResults(local.game!.session) ? 'table' : '', { replace: true })}
          />
        );
      }
      return (
        <GameScreens
          game={local.game}
          view={route.view}
          base=""
          navigate={navigate}
          onToast={setToast}
          onEndGame={() => {
            local.endGame();
            navigate('', { replace: true });
          }}
        />
      );
    }
    return (
      <Home
        session={session}
        roomCodes={savedSeats().map((s) => s.code)}
        onOpenRoom={(code) => navigate(`r/${code}`)}
        onCreateRoom={() => navigate('create')}
        onJoinRoom={() => navigate('join')}
        onContinue={() => navigate(localReady ? 'table' : 'players')}
        onNewGame={() => {
          local.startNew();
          navigate('players');
        }}
      />
    );
  };

  return (
    <>
      {screen()}
      <Toast message={toast} onDone={clearToast} />
    </>
  );
}
