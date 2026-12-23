import type { Navigate } from './App';
import type { Game } from './lib/game';
import { History } from './screens/History';
import { RoundEntry } from './screens/RoundEntry';
import { Settle } from './screens/Settle';
import { Table } from './screens/Table';
import { cx } from './ui';

export type Tab = 'table' | 'history' | 'settle';
export type GameView = { name: 'players' } | { name: Tab } | { name: 'round'; editId: string | null };

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'table', label: 'Table', icon: '🀄' },
  { id: 'history', label: 'Rounds', icon: '📜' },
  { id: 'settle', label: 'Settle up', icon: '🧧' },
];

/** The game itself: table, rounds, settling up. The same for one phone and for rooms. */
export function GameScreens({
  game,
  view,
  base,
  navigate,
  onToast,
  onEndGame,
}: {
  game: Game;
  view: Exclude<GameView, { name: 'players' }>;
  /** Where this game lives in the URL: "" or "r/BCDF/". */
  base: string;
  navigate: Navigate;
  onToast: (message: string) => void;
  onEndGame: (() => void) | null;
}) {
  const { session, room } = game;

  if (view.name === 'round') {
    return (
      <RoundEntry
        key={view.editId ?? 'new'}
        game={game}
        editRoundId={view.editId}
        onDone={(message) => {
          onToast(message);
          navigate(base + (view.editId ? 'history' : 'table'), { replace: true });
        }}
        onCancel={() => history.back()}
        onError={onToast}
      />
    );
  }

  const tab = view.name;
  const flagged = session.rounds.filter((r) => r.flaggedBy.length > 0).length;
  return (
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
          onClick={() => navigate(`${base}players`)}
          className="shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-sm font-bold"
        >
          {room ? (
            `Room ${room.code}`
          ) : (
            <>
              <span aria-hidden>⚙︎ </span>Players & rules
            </>
          )}
        </button>
      </header>

      {tab === 'table' && <Table game={game} onEnterRound={() => navigate(`${base}round`)} onError={onToast} />}
      {tab === 'history' && (
        <History game={game} onEdit={(id) => navigate(`${base}round/${encodeURIComponent(id)}`)} onError={onToast} />
      )}
      {tab === 'settle' && <Settle session={session} onToast={onToast} onEndGame={onEndGame} />}

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-imperial-deep/95 backdrop-blur">
        <ul className="mx-auto grid max-w-md grid-cols-3">
          {TABS.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => navigate(base + t.id, { replace: true })}
                aria-current={t.id === tab ? 'page' : undefined}
                className={cx(
                  'flex w-full flex-col items-center gap-0.5 pt-2 pb-1 text-xs font-bold',
                  t.id === tab ? 'text-gold' : 'text-cream/60',
                )}
              >
                <span className="text-xl" aria-hidden>
                  {t.icon}
                </span>
                <span>
                  {t.label}
                  {t.id === 'history' && flagged > 0 && <span aria-label={`${flagged} flagged`}> 🚩</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
