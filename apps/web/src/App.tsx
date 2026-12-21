import { useCallback, useEffect, useState } from 'react';
import { useLocalGame } from './lib/useLocalGame';
import { History } from './screens/History';
import { Home } from './screens/Home';
import { Players } from './screens/Players';
import { RoundEntry } from './screens/RoundEntry';
import { Settle } from './screens/Settle';
import { Table } from './screens/Table';
import { Toast, cx } from './ui';

type Tab = 'table' | 'history' | 'settle';
type Route =
  | { name: 'home' }
  | { name: 'players' }
  | { name: 'tab'; tab: Tab }
  | { name: 'round'; editId: string | null };

function parseRoute(hash: string): Route {
  const [, first = '', second] = hash.replace(/^#/, '').split('/');
  switch (first) {
    case 'players':
      return { name: 'players' };
    case 'table':
    case 'history':
    case 'settle':
      return { name: 'tab', tab: first };
    case 'round':
      return { name: 'round', editId: second ? decodeURIComponent(second) : null };
    default:
      return { name: 'home' };
  }
}

/** Hash routes keep the phone's back gesture working without a server. */
function useHashRoute() {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const navigate = useCallback((to: string, options: { replace?: boolean } = {}) => {
    if (options.replace) location.replace(`#/${to}`);
    else location.hash = `/${to}`;
  }, []);
  return { route, navigate };
}

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'table', label: 'Table', icon: '🀄' },
  { id: 'history', label: 'Rounds', icon: '📜' },
  { id: 'settle', label: 'Settle up', icon: '🧧' },
];

export function App() {
  const { session, dispatch, startNew, endGame } = useLocalGame();
  const { route, navigate } = useHashRoute();
  const [toast, setToast] = useState<string | null>(null);
  const clearToast = useCallback(() => setToast(null), []);

  const ready = session !== null && session.players.length >= 2 && session.bankerId !== null;

  // Send people somewhere sensible if the URL doesn't match the game state.
  useEffect(() => {
    if (route.name === 'home') return;
    if (!session) navigate('', { replace: true });
    else if (!ready && route.name !== 'players') navigate('players', { replace: true });
  }, [route, session, ready, navigate]);

  let screen;
  if (route.name === 'home' || !session) {
    screen = (
      <Home
        session={session}
        onContinue={() => navigate(ready ? 'table' : 'players')}
        onNewGame={() => {
          startNew();
          navigate('players');
        }}
      />
    );
  } else if (route.name === 'players' || !ready) {
    screen = (
      <Players
        session={session}
        dispatch={dispatch}
        onDone={() => navigate('table', { replace: true })}
        onBack={() => navigate(session.rounds.length > 0 ? 'table' : '', { replace: true })}
      />
    );
  } else if (route.name === 'round') {
    screen = (
      <RoundEntry
        key={route.editId ?? 'new'}
        session={session}
        editRoundId={route.editId}
        dispatch={dispatch}
        onDone={(message) => {
          setToast(message);
          navigate(route.editId ? 'history' : 'table', { replace: true });
        }}
        onCancel={() => history.back()}
        onError={setToast}
      />
    );
  } else {
    const tab = route.tab;
    screen = (
      <main className="mx-auto min-h-dvh max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-24">
        <header className="mb-4 flex items-center gap-2 text-cream">
          <button
            type="button"
            onClick={() => navigate('')}
            className="flex items-center gap-2 rounded-xl py-1 pr-2"
            aria-label="Home"
          >
            <span className="grid size-9 rotate-45 place-items-center rounded-lg border-2 border-gold bg-imperial-dark">
              <span className="-rotate-45 font-han text-lg font-bold text-gold">發</span>
            </span>
            <span className="font-display text-2xl font-extrabold">
              WhoChng<span className="text-gold">?</span>
            </span>
          </button>
          <span className="flex-1" />
          <button
            type="button"
            onClick={() => navigate('players')}
            className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-sm font-bold"
          >
            <span aria-hidden>⚙︎ </span>Players & rules
          </button>
        </header>

        {tab === 'table' && (
          <Table session={session} dispatch={dispatch} onEnterRound={() => navigate('round')} onError={setToast} />
        )}
        {tab === 'history' && (
          <History
            session={session}
            dispatch={dispatch}
            onEdit={(id) => navigate(`round/${encodeURIComponent(id)}`)}
            onError={setToast}
          />
        )}
        {tab === 'settle' && (
          <Settle
            session={session}
            onToast={setToast}
            onEndGame={() => {
              endGame();
              navigate('', { replace: true });
            }}
          />
        )}

        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-imperial-deep/95 backdrop-blur">
          <ul className="mx-auto grid max-w-md grid-cols-3">
            {TABS.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => navigate(t.id, { replace: true })}
                  aria-current={t.id === tab ? 'page' : undefined}
                  className={cx(
                    'flex w-full flex-col items-center gap-0.5 pt-2 pb-1 text-xs font-bold',
                    t.id === tab ? 'text-gold' : 'text-cream/60',
                  )}
                >
                  <span className="text-xl" aria-hidden>
                    {t.icon}
                  </span>
                  {t.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </main>
    );
  }

  return (
    <>
      {screen}
      <Toast message={toast} onDone={clearToast} />
    </>
  );
}
