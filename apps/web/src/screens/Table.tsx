import { useState } from 'react';
import {
  betIsFixed,
  canRunRounds,
  entryAmount,
  isMidRound,
  nextInSeat,
  sessionBalances,
  waitingFor,
  type Outcome,
  type Player,
  type PlayerId,
  type RoundEntry,
  type SessionAction,
} from '@whochng/core';
import { ResultSheet, type ResultTarget } from '../ResultSheet';
import { BetChip, BetSheet, ResultPad, resultLabel, useJustFinished } from '../game-ui';
import type { Game } from '../lib/game';
import { Avatar, Button, Card, Money, Sheet, cx } from '../ui';

interface Actions {
  run: (action: SessionAction) => void;
  openResult: (target: ResultTarget) => void;
  openBet: (playerId: PlayerId) => void;
  openEveryone: () => void;
}

export function Table({ game, onError }: { game: Game; onError: (message: string) => void }) {
  const { session, access } = game;
  const [target, setTarget] = useState<ResultTarget | null>(null);
  const [betFor, setBetFor] = useState<PlayerId | null>(null);
  // The round the "everyone" sheet was opened for. If the last person taps in meanwhile, the sheet
  // closes with the round, so its buttons can't fill in the next one.
  const [everyoneRound, setEveryoneRound] = useState<string | null>(null);
  const [helping, setHelping] = useState(false);
  const justFinished = useJustFinished(session.open.id);
  const me = session.players.find((p) => p.id === access.meId);
  const banker = session.players.find((p) => p.id === session.bankerId);
  const betting = session.players.find((p) => p.id === betFor) ?? null;
  const waiting = waitingFor(session);

  const run = async (action: SessionAction) => {
    const problem = await game.dispatch(action);
    if (problem) onError(problem);
  };
  const actions: Actions = {
    run: (action) => void run(action),
    openResult: setTarget,
    openBet: setBetFor,
    openEveryone: () => setEveryoneRound(session.open.id),
  };

  // On your own phone you're the card at the top. On a shared one, the banker is.
  const top = me ?? banker;
  const others = session.players.filter((p) => p.id !== top?.id);
  // The banker is who everyone is playing against, so they lead the list.
  others.sort((a, b) => Number(b.id === session.bankerId) - Number(a.id === session.bankerId));

  return (
    <>
      <div className="grid grid-cols-1 gap-4">
        {me && me.id !== session.bankerId ? (
          <MyCard game={game} me={me} banker={banker} disabled={justFinished} actions={actions} />
        ) : (
          banker && <BankerCard game={game} banker={banker} actions={actions} />
        )}
        <Card className="px-2 py-1">
          <ul className="divide-y divide-line">
            {others.map((p) => (
              <PlayerRow key={p.id} game={game} player={p} disabled={justFinished} actions={actions} />
            ))}
          </ul>
        </Card>
        {/* The banker's own card already has these. */}
        {access.isHost && me && me.id !== session.bankerId && (
          <Button variant="onRed" className="text-base" onClick={() => setHelping(true)}>
            Help {banker?.name ?? 'the banker'}
          </Button>
        )}
      </div>

      <Sheet open={helping} onClose={() => setHelping(false)} title={`Help ${banker?.name ?? 'the banker'}`}>
        <p className="mb-3 text-ink-soft">
          As the host you can do what the banker does, in case their phone dies. You can also tap a name on the table to
          enter that person's result.
        </p>
        <div className="pb-2">
          <BankControls game={game} actions={actions} onDone={() => setHelping(false)} />
        </div>
      </Sheet>

      <ResultSheet game={game} target={target} onClose={() => setTarget(null)} onError={onError} />
      <BetSheet
        player={betting}
        rules={session.rules}
        onSave={(bet) => betting && void run({ type: 'setBet', playerId: betting.id, bet })}
        onSitOut={
          betting && betting.id !== session.bankerId
            ? () => void run({ type: 'setSittingOut', playerId: betting.id, sittingOut: true })
            : null
        }
        onClose={() => setBetFor(null)}
      />
      <Sheet
        open={everyoneRound === session.open.id && waiting.length > 0}
        onClose={() => setEveryoneRound(null)}
        title={isMidRound(session) ? 'Everyone else' : 'Everyone'}
      >
        <div className="grid grid-cols-1 gap-3 pb-2">
          <p className="text-ink-soft">
            {waiting.map((p) => p.name).join(', ')}. For when the banker busts or gets a special hand. Anyone different
            can still be changed.
          </p>
          <ResultPad
            bet={null}
            rules={session.rules}
            onPick={(outcome, times) => {
              setEveryoneRound(null);
              void run({
                type: 'setResults',
                roundId: session.open.id,
                onlyMissing: true,
                results: waiting.map((p) => ({ playerId: p.id, outcome, times })),
              });
            }}
          />
        </div>
      </Sheet>
    </>
  );
}

/** Your own phone, when you're playing against the banker. */
function MyCard({
  game,
  me,
  banker,
  disabled,
  actions,
}: {
  game: Game;
  me: Player;
  banker: Player | undefined;
  disabled: boolean;
  actions: Actions;
}) {
  const { session } = game;
  const { open } = session;
  const entry = open.entries.find((e) => e.playerId === me.id);
  const last = session.rounds.at(-1);
  const lastEntry = last?.round.entries.find((e) => e.playerId === me.id);
  const waiting = waitingFor(session);

  return (
    <Card className="border-2 border-gold">
      <Headline player={me} total={sessionBalances(session).get(me.id) ?? 0} label={me.name} />
      {me.sittingOut ? (
        <Button
          variant="gold"
          block
          onClick={() => actions.run({ type: 'setSittingOut', playerId: me.id, sittingOut: false })}
        >
          I'm back in
        </Button>
      ) : entry ? (
        <div className="rounded-2xl bg-paper p-4 text-center ring-1 ring-line">
          <p className="font-display text-2xl font-extrabold">{resultLabel(entry)}</p>
          <p className="text-sm text-ink-soft">Waiting for {waiting.map((p) => p.name).join(', ')}</p>
          <button
            type="button"
            className="mt-2 min-h-10 px-4 text-sm font-semibold text-imperial underline"
            onClick={() => actions.openResult({ roundId: open.id, playerId: me.id })}
          >
            Change
          </button>
        </div>
      ) : open.joinedLate.includes(me.id) ? (
        <p className="py-4 text-center text-ink-soft">This round has started. You're in from the next one.</p>
      ) : (
        <ResultPad
          key={open.id} // every round starts at 1x again
          bet={me.bet}
          rules={session.rules}
          disabled={disabled}
          onPick={(outcome, times) =>
            actions.run({ type: 'setResults', roundId: open.id, results: [{ playerId: me.id, outcome, times }] })
          }
        />
      )}
      {!me.sittingOut && (
        <div className="mt-3 flex min-h-8 items-center justify-between gap-2 text-sm">
          <BetChip
            player={me}
            next={entry !== undefined}
            onClick={betIsFixed(session, me.id) ? null : () => actions.openBet(me.id)}
          />
          {last && lastEntry && !entry && (
            <span className="text-right text-ink-soft">
              Last round: {resultLabel(lastEntry).toLowerCase()}{' '}
              <button
                type="button"
                className="min-h-8 font-semibold text-imperial underline"
                aria-label="Change last round's result"
                onClick={() => actions.openResult({ roundId: last.id, playerId: me.id })}
              >
                Change
              </button>
            </span>
          )}
        </div>
      )}
      {!banker && <p className="text-center text-sm text-ink-soft">Nobody has the bank.</p>}
    </Card>
  );
}

/** The banker has nothing to tap: their result is everyone else's, the other way round. */
function BankerCard({ game, banker, actions }: { game: Game; banker: Player; actions: Actions }) {
  const { session, access, room } = game;
  const mine = banker.id === access.meId;
  const done = session.open.entries.length;
  const left = waitingFor(session).length;

  const total = sessionBalances(session).get(banker.id) ?? 0;

  return (
    <Card className="border-2 border-gold">
      {mine ? (
        <Headline player={banker} total={total} label="You're the banker" />
      ) : (
        // A shared phone needs the room for everyone's buttons.
        <div className="mb-3 flex items-center gap-3">
          <Avatar mascot={banker.mascot} size="lg" ring />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-2xl font-extrabold">{banker.name}</p>
            <p className="text-sm font-semibold text-gold-deep">Banker</p>
          </div>
          <Money cents={total} signed className="text-3xl" />
        </div>
      )}
      <p className={cx('mb-3 text-ink-soft', mine && 'text-center')}>
        {done > 0
          ? `${done} of ${done + left} in`
          : room
            ? 'Everyone taps their own result, and yours adds up by itself. Tap a name to do it for them.'
            : "Tap each player's result. The banker's adds up by itself."}
      </p>
      <BankControls game={game} actions={actions} />
    </Card>
  );
}

function Headline({ player, total, label }: { player: Player; total: number; label: string }) {
  return (
    <div role="group" aria-label="Your total" className="mb-3 grid justify-items-center gap-1 pt-1 text-center">
      <Avatar mascot={player.mascot} size="xl" ring={false} />
      <p className="mt-1 max-w-full truncate font-semibold text-ink-soft">{label}</p>
      <Money cents={total} signed className="text-6xl leading-none font-extrabold" />
    </div>
  );
}

/** Finish the round for everyone at once, or move the bank. */
function BankControls({ game, actions, onDone }: { game: Game; actions: Actions; onDone?: () => void }) {
  const { session } = game;
  const [choosing, setChoosing] = useState(false);
  const nextId = session.bankerId ? nextInSeat(session.players, session.bankerId) : undefined;
  const next = session.players.find((p) => p.id === nextId);
  const midRound = isMidRound(session);

  return (
    <div className="grid grid-cols-1 gap-2">
      <Button
        variant="secondary"
        className="text-base"
        disabled={waitingFor(session).length === 0}
        onClick={() => {
          onDone?.();
          actions.openEveryone();
        }}
      >
        {midRound ? 'Same result for everyone else' : 'Same result for everyone'}
      </Button>
      {!midRound && (
        <>
          <Button
            variant="secondary"
            className="min-w-0 text-base"
            disabled={!next}
            onClick={() => {
              onDone?.();
              actions.run({ type: 'passBank' });
            }}
          >
            <span className="truncate">Pass the bank to {next?.name ?? '…'}</span>
          </Button>
          <button
            type="button"
            className="min-h-10 text-sm font-semibold text-ink-soft underline"
            onClick={() => setChoosing(true)}
          >
            Choose another banker
          </button>
        </>
      )}
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Who's the banker?">
        <ul className="grid grid-cols-1 gap-2 pb-2">
          {session.players.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  actions.run({ type: 'setBanker', playerId: p.id });
                  setChoosing(false);
                  onDone?.();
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
    </div>
  );
}

function PlayerRow({
  game,
  player,
  disabled,
  actions,
}: {
  game: Game;
  player: Player;
  disabled: boolean;
  actions: Actions;
}) {
  const { session, access, room } = game;
  const { open } = session;
  const isBanker = player.id === session.bankerId;
  const entry = open.entries.find((e) => e.playerId === player.id);
  const total = sessionBalances(session).get(player.id) ?? 0;
  const offline = room !== null && !room.online.includes(player.id);
  const canTap = canRunRounds(access) && !isBanker;
  const waiting = isMidRound(session) && !entry && !isBanker && !open.joinedLate.includes(player.id);
  const note = [isBanker && 'Banker', offline && 'Disconnected'].filter(Boolean).join(' · ');
  const openResult = () => actions.openResult({ roundId: open.id, playerId: player.id });

  const name = (
    <>
      <p className="truncate font-display text-lg leading-tight font-bold">{player.name}</p>
      {note && <p className="text-sm font-semibold text-gold-deep">{note}</p>}
    </>
  );

  if (player.sittingOut) {
    return (
      <li className="flex items-center gap-3 px-2 py-3">
        <span className="opacity-50">
          <Avatar mascot={player.mascot} />
        </span>
        <div className="min-w-0 flex-1">
          {name}
          <p className="text-sm text-ink-soft">
            Sitting out
            {canTap && (
              <>
                .{' '}
                <button
                  type="button"
                  className="min-h-8 font-semibold text-imperial underline"
                  onClick={() => actions.run({ type: 'setSittingOut', playerId: player.id, sittingOut: false })}
                >
                  Back in
                </button>
              </>
            )}
          </p>
        </div>
        <Money cents={total} signed className="text-xl" />
      </li>
    );
  }

  // One phone for everyone: the common results are right there on every row.
  if (access.meId === null) {
    return (
      <li className="grid gap-2 px-2 py-3">
        <div className="flex items-center gap-3">
          <Avatar mascot={player.mascot} />
          <div className="min-w-0 flex-1">
            {name}
            <div className="mt-1">
              <BetChip player={player} next={entry !== undefined} onClick={() => actions.openBet(player.id)} />
            </div>
          </div>
          <div className="grid justify-items-end gap-1">
            <Money cents={total} signed className="text-xl" />
            {entry && (
              <button type="button" onClick={openResult} aria-label={`${player.name}: ${resultLabel(entry)}. Change`}>
                <ResultTag entry={entry} />
              </button>
            )}
          </div>
        </div>
        {!entry && <QuickResult player={player} disabled={disabled} actions={actions} roundId={open.id} />}
      </li>
    );
  }

  const row = (
    <>
      <Avatar mascot={player.mascot} ring={isBanker} />
      <div className="min-w-0 flex-1">
        {name}
        {!isBanker && (
          <p className="text-sm text-ink-soft">
            Bet <Money cents={entry?.bet ?? player.bet} />
          </p>
        )}
      </div>
      <div className="grid justify-items-end gap-1">
        <Money cents={total} signed className="text-xl" />
        {entry && <ResultTag entry={entry} />}
        {waiting && <span className="text-sm text-ink-soft">Not in yet</span>}
      </div>
    </>
  );
  const look = 'flex w-full items-center gap-3 px-2 py-3 text-left';
  return (
    <li>
      {canTap ? (
        <button
          type="button"
          disabled={disabled && !entry}
          className={cx(look, 'rounded-2xl hover:bg-black/5')}
          aria-label={`Enter ${player.name}'s result`}
          onClick={openResult}
        >
          {row}
        </button>
      ) : (
        <div className={look}>{row}</div>
      )}
    </li>
  );
}

function ResultTag({ entry }: { entry: RoundEntry }) {
  const amount = entryAmount(entry);
  return (
    <span
      className={cx(
        'inline-flex min-h-7 items-center rounded-full bg-paper px-3 text-sm font-bold ring-1 ring-line',
        amount > 0 ? 'text-win' : 'text-ink-soft',
      )}
    >
      {resultLabel(entry)}
    </span>
  );
}

/** One phone for the whole table: the two common results are one tap away for everybody. */
function QuickResult({
  player,
  roundId,
  disabled,
  actions,
}: {
  player: Player;
  roundId: string;
  disabled: boolean;
  actions: Actions;
}) {
  const pick = (outcome: Outcome) =>
    actions.run({ type: 'setResults', roundId, results: [{ playerId: player.id, outcome, times: 1 }] });
  const look = 'min-h-11 rounded-2xl font-display text-base font-bold active:scale-[0.97] disabled:opacity-40';
  return (
    <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
      <button
        type="button"
        disabled={disabled}
        className={cx(look, 'bg-ink text-cream')}
        aria-label={`${player.name} lost`}
        onClick={() => pick('lost')}
      >
        Lost
      </button>
      <button
        type="button"
        disabled={disabled}
        className={cx(look, 'bg-win text-white')}
        aria-label={`${player.name} won`}
        onClick={() => pick('won')}
      >
        Won
      </button>
      <button
        type="button"
        disabled={disabled}
        className={cx(look, 'bg-paper px-4 ring-1 ring-line')}
        aria-label={`More results for ${player.name}`}
        onClick={() => actions.openResult({ roundId, playerId: player.id })}
      >
        More
      </button>
    </div>
  );
}
