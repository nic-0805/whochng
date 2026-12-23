import { useState, type ReactNode } from 'react';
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
import { LiveCharacter, moodFor } from '../characters';
import type { Game } from '../lib/game';
import { Avatar, Card, ConfirmSheet, Money, Tag, TextButton } from '../ui';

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
      <div className="grid flex-1 content-center justify-items-center text-center">
        <LiveCharacter mascot="back" className="h-44" />
        <p className="mt-3 font-display text-3xl leading-none">No rounds yet</p>
        <p className="mt-2 max-w-64">A round shows up here once everyone's result is in.</p>
      </div>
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
  const canSet = (playerId: PlayerId) => canSetResult(access, session, recorded.id, playerId);
  // Keep the amounts lined up when only some of the rows can be fixed.
  const gap = round.entries.some((e) => canSet(e.playerId)) && <span className="w-7" />;
  const flaggedByMe = access.meId !== null && flaggedBy.includes(access.meId);
  const players = new Map(session.players.map((p) => [p.id, p]));
  const banker = players.get(round.bankerId);
  const missing = session.players.filter(
    (p) => p.id !== round.bankerId && !round.entries.some((e) => e.playerId === p.id),
  );

  return (
    <li>
      <Card className="px-3 pt-3 pb-2.5">
        <div className="mb-1.5 flex items-center gap-2 px-1">
          <h2 className="font-display text-2xl leading-none">Round {recorded.number}</h2>
          <span className="text-sm text-ink-soft">{timeFormat.format(recorded.playedAt)}</span>
          {recorded.editedAt !== null && <Tag className="bg-sun text-xs">edited</Tag>}
          <span className="flex-1" />
          {canFix && (
            <TextButton className="text-sm" onClick={onDelete}>
              Delete
            </TextButton>
          )}
        </div>
        <ul className="grid grid-cols-1 gap-1.5">
          <li className="flex items-center gap-2.5 px-1 py-1">
            {banker && <Avatar mascot={banker.mascot} mood={moodFor(bankerAmount(round))} size="sm" banker />}
            <Who name={banker?.name ?? 'Someone'} detail="Banker" />
            <Money cents={bankerAmount(round)} signed className="min-w-16 text-right text-xl" />
            {gap}
          </li>
          {round.entries.map((e) => (
            <EntryRow
              key={e.playerId}
              entry={e}
              name={players.get(e.playerId)?.name ?? 'Someone'}
              mascot={players.get(e.playerId)?.mascot}
              onFix={canSet(e.playerId) ? () => onFix(e.playerId) : null}
              gap={gap}
            />
          ))}
        </ul>
        {canFix && missing.length > 0 && (
          <p className="mt-1.5 px-1 text-sm text-ink-soft">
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
  gap,
}: {
  entry: RoundEntry;
  name: string;
  mascot: string | undefined;
  onFix: (() => void) | null;
  /** What to put where the button isn't. */
  gap: ReactNode;
}) {
  const how =
    entry.outcome === 'draw' ? 'Draw' : `${formatCents(entry.bet)}${entry.times > 1 ? ` × ${entry.times}` : ''}`;
  return (
    <li className="flex items-center gap-2.5 px-1">
      {mascot && <Avatar mascot={mascot} mood={moodFor(entryAmount(entry))} size="sm" />}
      <Who name={name} detail={how} />
      <Money cents={entryAmount(entry)} signed className="min-w-16 text-right text-xl" />
      {onFix ? (
        <TextButton className="w-7 text-sm" aria-label={`Fix ${name}'s result`} onClick={onFix}>
          Fix
        </TextButton>
      ) : (
        gap
      )}
    </li>
  );
}

function Who({ name, detail }: { name: string; detail: string }) {
  return (
    <span className="min-w-0 flex-1 leading-tight">
      <span className="block truncate font-bold">{name}</span>
      <span className="block text-sm text-ink-soft">{detail}</span>
    </span>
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
  if (names.length === 0) {
    return onFlag ? (
      <p className="mt-1.5 border-t-2 border-line pt-1 text-right text-sm">
        <TextButton onClick={() => onFlag(true)}>Something wrong?</TextButton>
      </p>
    ) : null;
  }
  return (
    <p className="blob-sm mt-2 flex items-center gap-3 border-3 border-ink bg-lose px-3 py-1.5 text-sm">
      <span className="flex-1 font-bold">Flagged by {names.join(', ')}</span>
      {onDismiss ? (
        <TextButton onClick={onDismiss}>It's correct</TextButton>
      ) : (
        <TextButton onClick={() => onFlag?.(!mine)}>{mine ? 'Remove flag' : 'Flag it too'}</TextButton>
      )}
    </p>
  );
}
