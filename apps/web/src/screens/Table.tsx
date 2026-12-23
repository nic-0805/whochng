import { useState } from 'react';
import {
  canActFor,
  canRunRounds,
  nextInSeat,
  sessionBalances,
  type Player,
  type PlayerId,
  type RoomAction,
  type SessionAction,
} from '@whochng/core';
import { BetChip, BetSheet } from '../game-ui';
import type { Game } from '../lib/game';
import { Avatar, Button, Card, Money, Sheet, cx } from '../ui';

export function Table({
  game,
  onEnterRound,
  onError,
}: {
  game: Game;
  onEnterRound: () => void;
  onError: (message: string) => void;
}) {
  const { session, access, room } = game;
  const [betFor, setBetFor] = useState<PlayerId | null>(null);
  const [chooseBanker, setChooseBanker] = useState(false);
  const balances = sessionBalances(session);
  const banker = session.players.find((p) => p.id === session.bankerId);
  const me = session.players.find((p) => p.id === access.meId);
  // Your own row comes first on your own phone; otherwise seating order.
  const others = session.players
    .filter((p) => p.id !== session.bankerId)
    .sort((a, b) => Number(b.id === access.meId) - Number(a.id === access.meId));
  const nextBankerId = banker ? nextInSeat(session.players, banker.id) : undefined;
  const nextBanker = session.players.find((p) => p.id === nextBankerId);
  const roundsAsBanker = session.rounds.length - session.bankerSinceRound;
  const betsLocked = room?.phase === 'dealt';
  const editing = session.players.find((p) => p.id === betFor);

  const run = async (action: SessionAction) => {
    const problem = await game.dispatch(action);
    if (problem) onError(problem);
  };
  const canOpenBet = (p: Player) => !betsLocked && (canActFor(access, p.id) || canRunRounds(access));

  return (
    <>
      <div className="grid grid-cols-1 gap-4">
        {banker && (
          <Card className="border-2 border-gold">
            <div className="flex items-center gap-3">
              <Avatar mascot={banker.mascot} size="lg" ring />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold tracking-widest text-gold-deep uppercase">
                  Banker · 庄家{banker.id === access.meId && ' · You'}
                </p>
                <p className="truncate font-display text-2xl font-extrabold">{banker.name}</p>
                <p className="text-sm text-ink-soft">
                  {roundsAsBanker === 0
                    ? 'Just took the bank'
                    : `Banked ${roundsAsBanker} ${roundsAsBanker === 1 ? 'round' : 'rounds'}`}
                  {session.settings.autoRotateEvery !== null &&
                    ` · passes in ${Math.max(0, session.settings.autoRotateEvery - roundsAsBanker)}`}
                </p>
              </div>
              <Money cents={balances.get(banker.id) ?? 0} signed className="text-2xl" />
            </div>
            {canRunRounds(access) && !betsLocked && (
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
            )}
          </Card>
        )}

        <Card className="px-2 py-1">
          <ul className="divide-y divide-line">
            {others.map((p) => {
              const offline = room !== null && !room.online.includes(p.id);
              return (
                <li key={p.id} className={cx('flex items-center gap-3 px-2 py-3', p.sittingOut && 'opacity-60')}>
                  <Avatar mascot={p.mascot} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg font-bold">
                      {p.name}
                      {p.id === access.meId && <span className="text-sm font-semibold text-gold-deep"> You</span>}
                      {offline && <span className="text-sm font-semibold text-ink-soft"> Disconnected</span>}
                    </p>
                    <BetChip
                      player={p}
                      locked={betsLocked}
                      canBet={canActFor(access, p.id)}
                      onClick={canOpenBet(p) ? () => setBetFor(p.id) : null}
                    />
                  </div>
                  <Money cents={balances.get(p.id) ?? 0} signed className="text-xl" />
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="h-28" />
      <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 bg-gradient-to-t from-imperial-deep via-imperial-deep/80 to-transparent px-4 pt-6 pb-2">
        <div className="mx-auto max-w-md">
          <NextStep
            game={game}
            banker={banker}
            me={me}
            onEnterRound={onEnterRound}
            onChangeBet={() => me && setBetFor(me.id)}
            onError={onError}
          />
        </div>
      </div>

      <BetSheet
        open={editing !== undefined && !betsLocked}
        player={editing}
        bet={editing?.bet ?? 0}
        rules={session.rules}
        canBet={editing !== undefined && canActFor(access, editing.id)}
        onSave={(bet) => editing && void run({ type: 'setBet', playerId: editing.id, bet })}
        onSitOut={
          editing && editing.id !== session.bankerId
            ? (sittingOut) => void run({ type: 'setSittingOut', playerId: editing.id, sittingOut })
            : undefined
        }
        onClose={() => setBetFor(null)}
      />

      <Sheet open={chooseBanker} onClose={() => setChooseBanker(false)} title="Who's the banker?">
        <ul className="grid grid-cols-1 gap-2 pb-2">
          {session.players.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  void run({ type: 'setBanker', playerId: p.id });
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

/** The one thing this person should do next, given their role and where the round is. */
function NextStep({
  game,
  banker,
  me,
  onEnterRound,
  onChangeBet,
  onError,
}: {
  game: Game;
  banker: Player | undefined;
  me: Player | undefined;
  onEnterRound: () => void;
  onChangeBet: () => void;
  onError: (message: string) => void;
}) {
  const { session, access, room } = game;
  const [steppedIn, setSteppedIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const roundNumber = session.rounds.length + 1;
  const big = 'min-h-14 text-xl';

  const enter = (
    <Button variant="gold" block className={big} onClick={onEnterRound}>
      Enter round {roundNumber} results
    </Button>
  );
  if (!room) return enter;

  const act = async (action: RoomAction) => {
    setBusy(true);
    const problem = await room.act(action);
    setBusy(false);
    if (problem) onError(problem);
  };
  const small = 'mt-1 w-full py-1.5 text-center text-sm font-semibold text-cream/80 underline';

  if (access.isBanker || (access.isHost && steppedIn)) {
    return room.phase === 'dealt' ? (
      <>
        {enter}
        <button type="button" className={small} disabled={busy} onClick={() => act({ type: 'unlockBets' })}>
          Open the bets again
        </button>
      </>
    ) : (
      <>
        <Button variant="gold" block className={big} disabled={busy} onClick={() => act({ type: 'lockBets' })}>
          Lock bets and deal
        </Button>
        {!access.isBanker && (
          <button type="button" className={small} onClick={() => setSteppedIn(false)}>
            {banker?.name} can do it
          </button>
        )}
      </>
    );
  }

  return (
    <>
      {room.phase === 'dealt' ? (
        <p className="rounded-2xl bg-imperial-dark px-4 py-3.5 text-center font-semibold text-cream ring-1 ring-gold/50">
          🔒 Bets locked. {banker?.name} will enter the results.
        </p>
      ) : me?.sittingOut ? (
        <Button
          variant="gold"
          block
          className={big}
          disabled={busy}
          onClick={() => act({ type: 'setSittingOut', playerId: me.id, sittingOut: false })}
        >
          I'm back in
        </Button>
      ) : (
        <Button variant="gold" block className={big} onClick={onChangeBet}>
          Change my bet
        </Button>
      )}
      {access.isHost && (
        <button type="button" className={small} onClick={() => setSteppedIn(true)}>
          Run the round for {banker?.name}
        </button>
      )}
    </>
  );
}
