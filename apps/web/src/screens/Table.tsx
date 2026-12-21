import { useState } from 'react';
import { nextInSeat, sessionBalances, type Player, type Session, type SessionAction } from '@whochng/core';
import { BetSheet } from '../game-ui';
import { Avatar, Button, Card, Money, Sheet, cx } from '../ui';

export function Table({
  session,
  dispatch,
  onEnterRound,
  onError,
}: {
  session: Session;
  dispatch: (action: SessionAction) => string | null;
  onEnterRound: () => void;
  onError: (message: string) => void;
}) {
  const [betFor, setBetFor] = useState<Player | null>(null);
  const [chooseBanker, setChooseBanker] = useState(false);
  const balances = sessionBalances(session);
  const banker = session.players.find((p) => p.id === session.bankerId);
  const others = session.players.filter((p) => p.id !== session.bankerId);
  const nextBankerId = banker ? nextInSeat(session.players, banker.id) : undefined;
  const nextBanker = session.players.find((p) => p.id === nextBankerId);
  const roundsAsBanker = session.rounds.length - session.bankerSinceRound;
  const run = (action: SessionAction) => {
    const problem = dispatch(action);
    if (problem) onError(problem);
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-4">
        {banker && (
          <Card className="border-2 border-gold">
            <div className="flex items-center gap-3">
              <Avatar mascot={banker.mascot} size="lg" ring />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold tracking-widest text-gold-deep uppercase">Banker · 庄家</p>
                <p className="truncate font-display text-2xl font-extrabold">{banker.name}</p>
                <p className="text-sm text-ink-soft">
                  {roundsAsBanker === 0 ? 'Just took the bank' : `Banked ${roundsAsBanker} ${roundsAsBanker === 1 ? 'round' : 'rounds'}`}
                  {session.settings.autoRotateEvery !== null &&
                    ` · passes in ${Math.max(0, session.settings.autoRotateEvery - roundsAsBanker)}`}
                </p>
              </div>
              <Money cents={balances.get(banker.id) ?? 0} signed className="text-2xl" />
            </div>
            <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
              <Button
                variant="secondary"
                className="min-h-11 min-w-0 text-base"
                disabled={!nextBanker}
                onClick={() => run({ type: 'passBank' })}
              >
                <span className="truncate">Pass to {nextBanker?.name ?? '…'}</span>
                <span aria-hidden>→</span>
              </Button>
              <Button variant="ghost" className="min-h-11 text-base" onClick={() => setChooseBanker(true)}>
                Change
              </Button>
            </div>
          </Card>
        )}

        <Card className="px-2 py-1">
          <ul className="divide-y divide-line">
            {others.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-2 py-3">
                <Avatar mascot={p.mascot} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-bold">{p.name}</p>
                  <button
                    type="button"
                    onClick={() => setBetFor(p)}
                    className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-gold-soft/70 px-2.5 py-0.5 text-sm font-bold text-imperial-deep ring-1 ring-gold/60"
                    aria-label={`Change ${p.name}'s bet`}
                  >
                    Bet <Money cents={p.bet} /> <span aria-hidden>✎</span>
                  </button>
                </div>
                <Money cents={balances.get(p.id) ?? 0} signed className="text-xl" />
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="h-20" />
      <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 px-4">
        <div className="mx-auto max-w-md">
          <Button variant="gold" block className="min-h-14 text-xl" onClick={onEnterRound}>
            Enter round {session.rounds.length + 1} results
          </Button>
        </div>
      </div>

      <BetSheet
        open={betFor !== null}
        name={betFor?.name ?? ''}
        mascot={betFor?.mascot ?? ''}
        bet={betFor?.bet ?? 0}
        rules={session.rules}
        onSave={(bet) => betFor && run({ type: 'setBet', playerId: betFor.id, bet })}
        onClose={() => setBetFor(null)}
      />

      <Sheet open={chooseBanker} onClose={() => setChooseBanker(false)} title="Who's the banker?">
        <ul className="grid gap-2 pb-2">
          {session.players.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  run({ type: 'setBanker', playerId: p.id });
                  setChooseBanker(false);
                }}
                className={cx(
                  'flex w-full items-center gap-3 rounded-2xl p-2 text-left ring-1',
                  p.id === session.bankerId ? 'bg-gold-soft ring-gold' : 'bg-paper ring-line',
                )}
              >
                <Avatar mascot={p.mascot} size="sm" />
                <span className="flex-1 font-display text-lg font-bold">{p.name}</span>
                {p.id === session.bankerId && <span className="pr-2 text-sm font-bold text-gold-deep">Banker</span>}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </>
  );
}
