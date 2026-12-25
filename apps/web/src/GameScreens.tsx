import type { Navigate } from './App';
import { characterFor } from './characters';
import { LeaveRoom } from './LeaveRoom';
import type { Game } from './lib/game';
import { usePageColor } from './lib/usePageColor';
import { useRoundToast } from './lib/useRoundToast';
import { Awards } from './screens/Awards';
import { History } from './screens/History';
import { Settle } from './screens/Settle';
import { Table } from './screens/Table';
import { Screen, cx } from './ui';

export type Tab = 'table' | 'history' | 'settle';
export type GameView = { name: 'players' } | { name: 'awards' } | { name: Tab };

const TABS: { id: Tab; label: string }[] = [
  { id: 'table', label: 'Table' },
  { id: 'history', label: 'Rounds' },
  { id: 'settle', label: 'Settle up' },
];

interface Props {
  game: Game;
  /** Where this game lives in the URL: "" or "r/BCDF/". */
  base: string;
  navigate: Navigate;
  onToast: (message: string) => void;
  onEndGame: (() => void) | null;
}

/** The game itself: table, rounds, settling up, awards. The same for one phone and for rooms. */
export function GameScreens({ view, ...props }: Props & { view: Exclude<GameView, { name: 'players' }> }) {
  const { game, base, navigate, onToast } = props;
  useRoundToast(game.session, game.access.meId, onToast);
  if (view.name === 'awards') {
    return <Awards game={game} onDone={() => navigate(`${base}settle`, { replace: true })} onToast={onToast} />;
  }
  return <Tabs tab={view.name} {...props} />;
}

function Tabs({ game, tab, base, navigate, onToast, onEndGame }: Props & { tab: Tab }) {
  const { session, room } = game;
  // Your phone is your colour. A shared one is the banker's.
  const face = session.players.find((p) => p.id === (game.access.meId ?? session.bankerId));
  usePageColor(characterFor(face?.mascot ?? '').color);
  const flagged = session.rounds.filter((r) => r.flaggedBy.length > 0).length;
  return (
    <Screen className="pb-[calc(4.75rem+env(safe-area-inset-bottom))]">
      <header className="mb-2 short:mb-0.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('')}
          className="font-display text-2xl leading-none"
          aria-label="Home"
        >
          WhoChng?
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => navigate(`${base}players`)}
            className="inked blob-sm min-h-9 shrink-0 bg-cream px-3 font-bold"
          >
            {room ? `Room ${room.code}` : 'Players & rules'}
          </button>
          {room && <LeaveRoom game={game} room={room} />}
        </div>
      </header>

      {tab === 'table' && <Table game={game} onError={onToast} />}
      {tab === 'history' && <History game={game} onError={onToast} />}
      {tab === 'settle' && (
        <Settle game={game} onToast={onToast} onEndGame={onEndGame} onAwards={() => navigate(`${base}awards`)} />
      )}

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t-4 border-ink bg-cream px-3 pt-2">
        <ul className="mx-auto grid max-w-md grid-cols-3 gap-1.5">
          {TABS.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => navigate(base + t.id, { replace: true })}
                aria-current={t.id === tab ? 'page' : undefined}
                className={cx(
                  'blob-sm flex min-h-11 w-full items-center justify-center gap-1.5 border-3 font-display text-lg leading-none',
                  t.id === tab ? 'border-ink bg-sun' : 'border-transparent',
                )}
              >
                {t.label}
                {t.id === 'history' && flagged > 0 && (
                  <>
                    {' '}
                    <span
                      role="img"
                      aria-label={`${flagged} flagged`}
                      className="grid size-6 place-items-center rounded-full border-2 border-ink bg-lose text-sm"
                    >
                      {flagged}
                    </span>
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </Screen>
  );
}
