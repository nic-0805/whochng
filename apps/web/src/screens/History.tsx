import { useState } from 'react';
import { roundResults, type RecordedRound, type Session, type SessionAction } from '@whochng/core';
import { handLabel } from '../game-ui';
import { Avatar, Card, ConfirmSheet, Money } from '../ui';

const timeFormat = new Intl.DateTimeFormat('en-SG', { hour: 'numeric', minute: '2-digit' });

export function History({
  session,
  dispatch,
  onEdit,
  onError,
}: {
  session: Session;
  dispatch: (action: SessionAction) => string | null;
  onEdit: (roundId: string) => void;
  onError: (message: string) => void;
}) {
  const [deleting, setDeleting] = useState<RecordedRound | null>(null);

  if (session.rounds.length === 0) {
    return (
      <Card className="py-10 text-center">
        <p className="text-4xl">🃏</p>
        <p className="mt-2 font-display text-xl font-bold">No rounds yet</p>
        <p className="text-ink-soft">Rounds show up here once the banker saves them.</p>
      </Card>
    );
  }

  return (
    <>
      <ol className="grid grid-cols-1 gap-3">
        {[...session.rounds].reverse().map((r) => (
          <RoundCard key={r.id} session={session} recorded={r} onEdit={() => onEdit(r.id)} onDelete={() => setDeleting(r)} />
        ))}
      </ol>
      <ConfirmSheet
        open={deleting !== null}
        title={`Delete round ${deleting?.number}?`}
        body="Everyone's totals will be recalculated without it. This can't be undone."
        confirmLabel="Delete"
        danger
        onConfirm={() => {
          if (!deleting) return;
          const problem = dispatch({ type: 'deleteRound', id: deleting.id });
          if (problem) onError(problem);
        }}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}

function RoundCard({
  session,
  recorded,
  onEdit,
  onDelete,
}: {
  session: Session;
  recorded: RecordedRound;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { round } = recorded;
  const players = new Map(session.players.map((p) => [p.id, p]));
  const results = roundResults(round);
  const bankerNet = -[...results.values()].reduce((a, b) => a + b, 0);
  const banker = players.get(round.bankerId);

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
          <button type="button" onClick={onEdit} className="rounded-full px-3 py-1 text-sm font-semibold text-imperial hover:bg-black/5">
            Edit
          </button>
          <button type="button" onClick={onDelete} className="rounded-full px-3 py-1 text-sm font-semibold text-ink-soft hover:bg-black/5">
            Delete
          </button>
        </div>
        <ul className="grid gap-1.5">
          <li className="flex items-center gap-2 rounded-xl bg-gold-soft/50 px-2 py-1.5">
            {banker && <Avatar mascot={banker.mascot} size="sm" ring />}
            <span className="flex-1 truncate font-semibold">
              {banker?.name ?? 'Banker'} <span className="text-xs text-gold-deep">BANKER</span>
            </span>
            <span className="text-sm text-ink-soft">{handLabel(round.bankerHand)}</span>
            <Money cents={bankerNet} signed className="w-16 text-right" />
          </li>
          {round.entries.map((e) => {
            const p = players.get(e.playerId);
            return (
              <li key={e.playerId} className="flex items-center gap-2 px-2">
                {p && <Avatar mascot={p.mascot} size="sm" />}
                <span className="flex-1 truncate">{p?.name ?? 'Someone'}</span>
                <span className="text-sm text-ink-soft">{handLabel(e.hand)}</span>
                <Money cents={results.get(e.playerId) ?? 0} signed className="w-16 text-right" />
              </li>
            );
          })}
        </ul>
      </Card>
    </li>
  );
}
