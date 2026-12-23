import { useState } from 'react';
import { formatCents, sessionBalances, settle, type Session } from '@whochng/core';
import { Avatar, Button, Card, ConfirmSheet, Money, cx } from '../ui';

/** Plain-text summary to paste into the group chat. */
export function summaryText(session: Session): string {
  const names = new Map(session.players.map((p) => [p.id, p.name]));
  const balances = [...sessionBalances(session)].sort((a, b) => b[1] - a[1]);
  const payments = settle(sessionBalances(session));
  const lines = [
    `WhoChng? 🧧 ${session.rounds.length} rounds`,
    '',
    ...balances.map(([id, cents]) => `${names.get(id)}: ${formatCents(cents, { signed: true })}`),
    '',
    payments.length === 0 ? 'Everyone is even. Huat ah!' : 'To settle:',
    ...payments.map((t) => `${names.get(t.from)} → ${names.get(t.to)} ${formatCents(t.amount)}`),
  ];
  return lines.join('\n');
}

export function Settle({
  session,
  onEndGame,
  onToast,
}: {
  session: Session;
  /** null in a room: it isn't one person's to clear, and expires by itself. */
  onEndGame: (() => void) | null;
  onToast: (message: string) => void;
}) {
  const [confirmEnd, setConfirmEnd] = useState(false);
  const balances = sessionBalances(session);
  const players = new Map(session.players.map((p) => [p.id, p]));
  const ranked = [...session.players].sort((a, b) => (balances.get(b.id) ?? 0) - (balances.get(a.id) ?? 0));
  const payments = settle(balances);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText(session));
      onToast('Copied! Paste it in the group chat.');
    } catch {
      onToast("Couldn't copy on this browser");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4">
      <Card>
        <h2 className="mb-2 font-display text-xl font-extrabold">Who pays whom</h2>
        {payments.length === 0 ? (
          <p className="py-3 text-center text-ink-soft">
            {session.rounds.length === 0 ? 'Play a round first.' : 'Everyone is even. Huat ah! 🎉'}
          </p>
        ) : (
          <ul className="grid gap-2">
            {payments.map((t, i) => {
              const from = players.get(t.from);
              const to = players.get(t.to);
              return (
                <li key={i} className="flex items-center gap-2 rounded-2xl bg-paper p-2 ring-1 ring-line">
                  {from && <Avatar mascot={from.mascot} size="sm" />}
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate font-bold">{from?.name}</span>
                    <span className="text-sm text-ink-soft">pays {to?.name}</span>
                  </span>
                  <Money cents={t.amount} className="text-xl text-imperial" />
                  <span aria-hidden className="text-ink-soft">
                    →
                  </span>
                  {to && <Avatar mascot={to.mascot} size="sm" />}
                </li>
              );
            })}
          </ul>
        )}
        {payments.length > 0 && (
          <p className="mt-3 text-center text-xs text-ink-soft">
            {payments.length === 1 ? '1 payment settles' : `${payments.length} payments settle`} everything. PayNow QR
            codes coming soon.
          </p>
        )}
      </Card>

      <Card className="px-2 py-1">
        <h2 className="px-2 pt-2 font-display text-xl font-extrabold">Final totals</h2>
        <ol className="divide-y divide-line">
          {ranked.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 px-2 py-2.5">
              <span className="tabular w-5 text-center font-display font-bold text-ink-soft">{i + 1}</span>
              <Avatar mascot={p.mascot} size="sm" />
              <span className="flex-1 truncate font-semibold">{p.name}</span>
              <Money cents={balances.get(p.id) ?? 0} signed className="text-lg" />
            </li>
          ))}
        </ol>
      </Card>

      <div className={cx('grid gap-3', onEndGame ? 'grid-cols-2' : 'grid-cols-1')}>
        <Button variant="gold" className="text-base" onClick={copy} disabled={session.rounds.length === 0}>
          Copy summary
        </Button>
        {onEndGame && (
          <Button variant="secondary" className="text-base" onClick={() => setConfirmEnd(true)}>
            End game
          </Button>
        )}
      </div>

      <ConfirmSheet
        open={confirmEnd}
        title="End this game?"
        body="The game will be cleared from this phone. Copy the summary first so nobody 'forgets' what they owe."
        confirmLabel="End game"
        danger
        onConfirm={() => onEndGame?.()}
        onClose={() => setConfirmEnd(false)}
      />
    </div>
  );
}
