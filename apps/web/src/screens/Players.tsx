import { useState } from 'react';
import { MAX_NAME_LENGTH, MAX_PLAYERS, formatCents, type Session, type SessionAction } from '@whochng/core';
import { newId } from '../lib/useLocalGame';
import { MASCOTS, firstFreeMascot } from '../mascots';
import { Avatar, Button, Card, cx } from '../ui';
import { RulesSheet, rulesSummary } from './RulesSheet';

/** Add players and set house rules. Used before the first round and for late joiners. */
export function Players({
  session,
  dispatch,
  onDone,
  onBack,
}: {
  session: Session;
  dispatch: (action: SessionAction) => string | null;
  onDone: () => void;
  onBack: () => void;
}) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const started = session.rounds.length > 0;
  const enough = session.players.length >= 2;

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
      <header className="mb-4 flex items-center gap-2 text-cream">
        <button type="button" onClick={onBack} className="rounded-full px-2 py-1 text-2xl" aria-label="Back">
          ←
        </button>
        <h1 className="font-display text-3xl font-extrabold">Who's playing?</h1>
      </header>

      <div className="grid grid-cols-1 gap-4">
        <Card>
          {session.players.length === 0 ? (
            <p className="py-2 text-center text-ink-soft">Add everyone at the table. The first person is the banker.</p>
          ) : (
            <ul className="divide-y divide-line">
              {session.players.map((p) => (
                <PlayerRow key={p.id} session={session} id={p.id} dispatch={dispatch} />
              ))}
            </ul>
          )}
        </Card>

        {session.players.length < MAX_PLAYERS && <AddPlayer session={session} dispatch={dispatch} />}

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

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-imperial-deep via-imperial-deep/90 to-transparent px-4 pt-6">
        <div className="mx-auto max-w-md">
          <Button variant="gold" block disabled={!enough} onClick={onDone}>
            {started ? 'Back to the table' : enough ? 'Start playing' : 'Add at least 2 players'}
          </Button>
        </div>
      </div>

      <RulesSheet open={rulesOpen} onClose={() => setRulesOpen(false)} session={session} dispatch={dispatch} />
    </main>
  );
}

function PlayerRow({
  session,
  id,
  dispatch,
}: {
  session: Session;
  id: string;
  dispatch: (action: SessionAction) => string | null;
}) {
  const player = session.players.find((p) => p.id === id)!;
  const [error, setError] = useState<string | null>(null);
  const isBanker = session.bankerId === id;

  return (
    <li className="py-2.5">
      <div className="flex items-center gap-3">
        <Avatar mascot={player.mascot} ring={isBanker} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-bold">{player.name}</p>
          <p className="text-sm text-ink-soft">
            {isBanker ? 'Banker' : `Bet ${formatCents(player.bet)}`}
          </p>
        </div>
        <button
          type="button"
          className="rounded-full px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-black/5"
          onClick={() => setError(dispatch({ type: 'removePlayer', id }))}
        >
          Remove
        </button>
      </div>
      {error && <p className="mt-1 text-sm text-lose">{error}</p>}
    </li>
  );
}

function AddPlayer({
  session,
  dispatch,
}: {
  session: Session;
  dispatch: (action: SessionAction) => string | null;
}) {
  const taken = session.players.map((p) => p.mascot);
  const [name, setName] = useState('');
  const [mascot, setMascot] = useState(() => firstFreeMascot(taken));
  const [error, setError] = useState<string | null>(null);

  const add = () => {
    const problem = dispatch({ type: 'addPlayer', id: newId(), name, mascot });
    setError(problem);
    if (!problem) {
      setName('');
      setMascot(firstFreeMascot([...taken, mascot]));
    }
  };

  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <h2 className="mb-3 font-display text-xl font-bold">Add a player</h2>
        <div className="flex gap-2">
          <input
            aria-label="Player name"
            placeholder="Name"
            value={name}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => setName(e.target.value)}
            className="min-h-12 min-w-0 flex-1 rounded-2xl bg-paper px-4 text-lg ring-1 ring-line outline-none focus:ring-2 focus:ring-imperial"
          />
          <Button type="submit" disabled={name.trim() === ''}>
            Add
          </Button>
        </div>
        {error && <p className="mt-2 text-sm text-lose">{error}</p>}

        <p className="mt-4 mb-2 text-sm font-semibold text-ink-soft">Pick a lucky mascot</p>
        <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Mascot">
          {MASCOTS.map((m) => {
            const selected = m.id === mascot;
            const used = taken.includes(m.id);
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={m.name}
                title={m.name}
                onClick={() => setMascot(m.id)}
                className={cx(
                  'grid aspect-square place-items-center rounded-2xl text-2xl transition active:scale-95',
                  selected ? 'ring-3 ring-imperial' : 'ring-1 ring-line',
                  used && !selected && 'opacity-35',
                )}
                style={{ backgroundColor: m.tint }}
              >
                {m.emoji}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-center text-sm font-semibold">{MASCOTS.find((m) => m.id === mascot)?.name}</p>
      </form>
    </Card>
  );
}
