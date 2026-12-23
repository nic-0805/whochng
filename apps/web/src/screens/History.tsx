import { useState } from 'react';
import {
  bankerAmount,
  canFixRound,
  canSetResult,
  entryAmount,
  formatCents,
  type PlayerId,
  type RecordedRound,
  type RoundEntry,
  type SessionAction,
} from '@whochng/core';
import { ResultSheet, type ResultTarget } from '../ResultSheet';
import type { Game } from '../lib/game';
import { Avatar, Card, ConfirmSheet, Money } from '../ui';

const timeFormat = new Intl.DateTimeFormat('en-SG', { hour: 'numeric', minute: '2-digit' });

export function History({ game, onError }: { game: Game; onError: (message: string) => void }) {
  const { session } = game;
  const [target, setTarget] = useState<ResultTarget | null>(null);
  const [deleting, setDeleting] = useState<RecordedRound | null>(null);
  const run = async (action: SessionAction) => {
    const problem = await game.dispatch(action);
    if (problem) onError(problem);
  };

  if (session.rounds.length === 0) {
    return (
      <Card className="py-10 text-center">
        <p className="font-display text-xl font-bold">No rounds yet</p>
        <p className="text-ink-soft">A round shows up here once everyone's result is in.</p>
      </Card>
    );
  }

  return (
    <>
      <ol className="grid grid-cols-1 gap-3">
        {[...session.rounds].reverse().map((r) => (
          <RoundCard
            key={r.id}
            game={game}
            recorded={r}
            run={run}
            onFix={(playerId) => setTarget({ roundId: r.id, playerId })}
            onDelete={() => setDeleting(r)}
          />
        ))}
      </ol>
      <ResultSheet game={game} target={target} onClose={() => setTarget(null)} onError={onError} />
      <ConfirmSheet
        open={deleting !== null}
        title={`Delete round ${deleting?.number}?`}
        body="Everyone's totals will be recalculated without it. This can't be undone."
        confirmLabel="Delete"
        danger
        onConfirm={() => deleting && void run({ type: 'deleteRound', id: deleting.id })}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

function RoundCard({
  game,
  recorded,
  run,
  onFix,
  onDelete,
}: {
  game: Game;
  recorded: RecordedRound;
  run: (action: SessionAction) => void;
  onFix: (playerId: PlayerId) => void;
  onDelete: () => void;
}) {
  const { session, access, room } = game;
  const { round, flaggedBy } = recorded;
  const canFix = canFixRound(access, recorded);
  const flaggedByMe = access.meId !== null && flaggedBy.includes(access.meId);
  const players = new Map(session.players.map((p) => [p.id, p]));
  const banker = players.get(round.bankerId);
  const missing = session.players.filter(
    (p) => p.id !== round.bankerId && !round.entries.some((e) => e.playerId === p.id),
  );

  return (
    <li>
      <Card className="py-3">
        <div className="mb-2 flex items-center gap-2">
          <h2 className="font-display text-lg font-extrabold">Round {recorded.number}</h2>
          <span className="text-sm text-ink-soft">{timeFormat.format(recorded.playedAt)}</span>
          {recorded.editedAt !== null && (
            <span className="rounded-full bg-gold-soft px-2 py-0.5 text-xs font-bold text-imperial-deep">edited</span>
          )}
          <span className="flex-1" />
          {canFix && (
            <button
              type="button"
              onClick={onDelete}
              className="min-h-8 rounded-full px-3 text-sm font-semibold text-ink-soft hover:bg-black/5"
            >
              Delete
            </button>
          )}
        </div>
        <ul className="grid gap-1.5">
          <li className="flex items-center gap-2 rounded-xl bg-gold-soft/50 px-2 py-1.5">
            {banker && <Avatar mascot={banker.mascot} size="sm" ring />}
            <span className="flex-1 truncate font-semibold">
              {banker?.name ?? 'Banker'} <span className="text-xs text-gold-deep">BANKER</span>
            </span>
            <Money cents={bankerAmount(round)} signed className="w-20 text-right" />
          </li>
          {round.entries.map((e) => (
            <EntryRow
              key={e.playerId}
              entry={e}
              name={players.get(e.playerId)?.name ?? 'Someone'}
              mascot={players.get(e.playerId)?.mascot}
              onFix={canSetResult(access, session, recorded.id, e.playerId) ? () => onFix(e.playerId) : null}
            />
          ))}
        </ul>
        {canFix && missing.length > 0 && (
          <p className="mt-2 px-2 text-sm text-ink-soft">
            Not in this round:{' '}
            {missing.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ', '}
                <button
                  type="button"
                  className="min-h-8 underline"
                  aria-label={`Add ${p.name} to round ${recorded.number}`}
                  onClick={() => onFix(p.id)}
                >
                  {p.name}
                </button>
              </span>
            ))}
          </p>
        )}
        {room && (
          <Flags
            names={flaggedBy.map((id) => players.get(id)?.name ?? 'Someone')}
            mine={flaggedByMe}
            onFlag={
              access.meId && !(canFix && !flaggedByMe)
                ? (flagged) => run({ type: 'flagRound', id: recorded.id, playerId: access.meId!, flagged })
                : null
            }
            onDismiss={canFix ? () => run({ type: 'clearFlags', id: recorded.id }) : null}
          />
        )}
      </Card>
    </li>
  );
}

/** "Won $10", with how: the bet, and the payout for a special hand. */
function EntryRow({
  entry,
  name,
  mascot,
  onFix,
}: {
  entry: RoundEntry;
  name: string;
  mascot: string | undefined;
  onFix: (() => void) | null;
}) {
  const how =
    entry.outcome === 'draw' ? 'Draw' : `${formatCents(entry.bet)}${entry.times > 1 ? ` × ${entry.times}` : ''}`;
  return (
    <li className="flex items-center gap-2 px-2">
      {mascot && <Avatar mascot={mascot} size="sm" />}
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="text-sm text-ink-soft">{how}</span>
      <Money cents={entryAmount(entry)} signed className="w-16 text-right" />
      {onFix && (
        <button
          type="button"
          className="min-h-9 pl-1 text-sm font-semibold text-imperial underline"
          aria-label={`Fix ${name}'s result`}
          onClick={onFix}
        >
          Fix
        </button>
      )}
    </li>
  );
}

/** "This doesn't look right": anyone can raise it, and the banker fixes or dismisses it. */
function Flags({
  names,
  mine,
  onFlag,
  onDismiss,
}: {
  names: string[];
  mine: boolean;
  /** null for people who can simply fix the round themselves. */
  onFlag: ((flagged: boolean) => void) | null;
  onDismiss: (() => void) | null;
}) {
  const link = 'font-semibold text-imperial underline';
  if (names.length === 0) {
    return onFlag ? (
      <p className="mt-2 border-t border-line pt-2 text-right text-sm">
        <button type="button" className={link} onClick={() => onFlag(true)}>
          Something wrong?
        </button>
      </p>
    ) : null;
  }
  return (
    <p className="mt-2 flex items-center gap-3 rounded-xl bg-lose/10 px-3 py-2 text-sm">
      <span className="flex-1">Flagged by {names.join(', ')}</span>
      {onDismiss ? (
        <button type="button" className={link} onClick={onDismiss}>
          It's correct
        </button>
      ) : (
        <button type="button" className={link} onClick={() => onFlag?.(!mine)}>
          {mine ? 'Remove flag' : 'Flag it too'}
        </button>
      )}
    </p>
  );
}
