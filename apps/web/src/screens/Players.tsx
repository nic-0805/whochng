import { useState } from 'react';
import { MAX_PLAYERS, formatCents, hasResults, type Player } from '@whochng/core';
import { SeatForm } from '../SeatForm';
import type { Game } from '../lib/game';
import { newId } from '../lib/useLocalGame';
import { Avatar, BottomBar, Button, Card, ScreenHeader } from '../ui';
import { RulesSheet, rulesSummary } from './RulesSheet';

/** Add players and set house rules. For one shared phone; rooms use the Lobby. */
export function Players({ game, onDone, onBack }: { game: Game; onDone: () => void; onBack: () => void }) {
  const { session } = game;
  const [rulesOpen, setRulesOpen] = useState(false);
  const started = hasResults(session);
  const enough = session.players.length >= 2;

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
      <ScreenHeader title="Who's playing?" onBack={onBack} />

      <div className="grid grid-cols-1 gap-4">
        <Card>
          {session.players.length === 0 ? (
            <p className="py-2 text-center text-ink-soft">Add everyone at the table. The first person is the banker.</p>
          ) : (
            <ul className="divide-y divide-line">
              {session.players.map((p) => (
                <PlayerRow key={p.id} game={game} player={p} />
              ))}
            </ul>
          )}
        </Card>

        {session.players.length < MAX_PLAYERS && <AddPlayer game={game} />}

        <Card>
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <h2 className="font-display text-xl font-bold">House rules</h2>
              <p className="mt-1 text-sm text-ink-soft">{rulesSummary(session)}</p>
            </div>
            <Button variant="secondary" className="min-h-10 px-4 text-base" onClick={() => setRulesOpen(true)}>
              Edit
            </Button>
          </div>
        </Card>
      </div>

      <BottomBar>
        <Button variant="gold" block disabled={!enough} onClick={onDone}>
          {started ? 'Back to the table' : enough ? 'Start playing' : 'Add at least 2 players'}
        </Button>
      </BottomBar>

      <RulesSheet open={rulesOpen} onClose={() => setRulesOpen(false)} game={game} />
    </main>
  );
}

function PlayerRow({ game, player }: { game: Game; player: Player }) {
  const [error, setError] = useState<string | null>(null);
  const isBanker = game.session.bankerId === player.id;

  return (
    <li className="py-2.5">
      <div className="flex items-center gap-3">
        <Avatar mascot={player.mascot} ring={isBanker} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-bold">{player.name}</p>
          <p className="text-sm text-ink-soft">{isBanker ? 'Banker' : `Bet ${formatCents(player.bet)}`}</p>
        </div>
        <button
          type="button"
          className="rounded-full px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-black/5"
          onClick={async () => setError(await game.dispatch({ type: 'removePlayer', id: player.id }))}
        >
          Remove
        </button>
      </div>
      {error && <p className="mt-1 text-sm text-lose">{error}</p>}
    </li>
  );
}

function AddPlayer({ game }: { game: Game }) {
  return (
    <Card>
      <h2 className="mb-3 font-display text-xl font-bold">Add a player</h2>
      <SeatForm
        submitLabel="Add"
        resetAfter
        taken={game.session.players.map((p) => p.mascot)}
        onSubmit={(name, mascot) => game.dispatch({ type: 'addPlayer', id: newId(), name, mascot })}
      />
    </Card>
  );
}
