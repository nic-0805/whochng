import { useState, type CSSProperties, type ReactNode } from 'react';
import {
  betIsFixed,
  canRunRounds,
  entryAmount,
  formatCents,
  isMidRound,
  nextInSeat,
  sessionBalances,
  waitingFor,
  type Outcome,
  type Player,
  type PlayerId,
  type RoundEntry,
  type Session,
  type SessionAction,
} from '@whochng/core';
import { ResultSheet, type ResultTarget } from '../ResultSheet';
import { BetChip, BetSheet, ResultPad, resultLabel, useJustFinished } from '../game-ui';
import { CharacterArt, LiveCharacter, characterFor, useReaction } from '../characters';
import type { Game } from '../lib/game';
import { feelingOf } from '../lib/mood';
import { useSpeech } from '../lib/speech';
import { Avatar, BigTotal, Bubble, Button, Money, Sheet, Tag, TextButton, cx } from '../ui';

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
  // Your own character talks to you. On a shared phone it's the banker's.
  const speech = useSpeech(session, access.meId ?? session.bankerId);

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

  const parts = { game, disabled: justFinished, actions, speech };
  return (
    <>
      {!me ? (
        <SharedTable {...parts} />
      ) : me.id === session.bankerId ? (
        <BankerTable {...parts} banker={me} />
      ) : (
        <PlayerTable {...parts} me={me} onHelp={access.isHost ? () => setHelping(true) : null} />
      )}

      <Sheet open={helping} onClose={() => setHelping(false)} title={`Help ${banker?.name ?? 'the banker'}`}>
        <p className="mb-4">
          As the host you can do what the banker does, in case their phone dies. You can also tap a face on the table to
          enter that person's result.
        </p>
        <div className="grid grid-cols-1 gap-3.5 pb-2">
          <EveryoneButton
            game={game}
            onClick={() => {
              setHelping(false);
              actions.openEveryone();
            }}
          />
          <PassBank game={game} actions={actions} onDone={() => setHelping(false)} />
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
          <p>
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

interface Parts {
  game: Game;
  /** The round has only just ended: too early to tap a result for the next one. */
  disabled: boolean;
  actions: Actions;
}

interface TableParts extends Parts {
  /** What the big character is saying. */
  speech: string | null;
}

/** Your own phone, when you're playing against the banker. */
function PlayerTable({
  game,
  me,
  disabled,
  actions,
  speech,
  onHelp,
}: TableParts & { me: Player; onHelp: (() => void) | null }) {
  const { session } = game;
  const { open } = session;
  const banker = session.players.find((p) => p.id === session.bankerId);
  const entry = open.entries.find((e) => e.playerId === me.id);
  const last = session.rounds.at(-1);
  const lastEntry = last?.round.entries.find((e) => e.playerId === me.id);
  const others = session.players.filter((p) => p.id !== me.id);
  // The banker is who everyone is playing against, so they come first.
  others.sort((a, b) => Number(b.id === session.bankerId) - Number(a.id === session.bankerId));

  return (
    <div className="flex flex-1 flex-col">
      {/* In front of a certain long arm. */}
      <ul className="no-scrollbar relative z-1 -mx-4 flex gap-2.5 overflow-x-auto px-3 pt-1 pb-2 short:pt-0 short:pb-0">
        {others.map((p) => (
          <Seat key={p.id} game={game} player={p} disabled={disabled} actions={actions} />
        ))}
      </ul>

      <Hero
        session={session}
        player={me}
        speech={speech}
        left={
          last && lastEntry && !entry && !me.sittingOut ? (
            <p className="blob-sm w-26 bg-cream/85 px-2 py-1 text-sm leading-tight">
              <span>Last round: {resultLabel(lastEntry).toLowerCase()}</span>
              <TextButton
                className="block"
                aria-label="Change last round's result"
                onClick={() => actions.openResult({ roundId: last.id, playerId: me.id })}
              >
                Change
              </TextButton>
            </p>
          ) : null
        }
        right={
          me.sittingOut ? null : (
            <BetChip
              player={me}
              next={entry !== undefined}
              onClick={betIsFixed(session, me.id) ? null : () => actions.openBet(me.id)}
            />
          )
        }
      />

      {me.sittingOut ? (
        <BackIn player={me} actions={actions} />
      ) : entry ? (
        <div className="inked blob bg-cream px-4 py-3 text-center">
          <p className="font-display text-4xl leading-none">{resultLabel(entry)}</p>
          <p className="mt-2 font-bold">
            Waiting for{' '}
            {waitingFor(session)
              .map((p) => p.name)
              .join(', ')}
          </p>
          <TextButton
            className="mt-1 text-sm"
            onClick={() => actions.openResult({ roundId: open.id, playerId: me.id })}
          >
            Tapped wrongly? Change
          </TextButton>
        </div>
      ) : open.joinedLate.includes(me.id) ? (
        <p className="inked blob bg-cream px-4 py-6 text-center text-lg font-bold">
          This round has started. You're in from the next one.
        </p>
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
      {onHelp && (
        <TextButton className="mt-1 self-center" onClick={onHelp}>
          Help {banker?.name ?? 'the banker'}
        </TextButton>
      )}
    </div>
  );
}

function BackIn({ player, actions }: { player: Player; actions: Actions }) {
  return (
    <Button block onClick={() => actions.run({ type: 'setSittingOut', playerId: player.id, sittingOut: false })}>
      I'm back in
    </Button>
  );
}

/** The banker has nothing to tap: their result is everyone else's, the other way round. */
function BankerTable({ game, banker, disabled, actions, speech }: TableParts & { banker: Player }) {
  const { session } = game;
  const others = session.players.filter((p) => p.id !== banker.id);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <BankerHead session={session} banker={banker} speech={speech} mine />
      {/* Left in the middle of a round, and came back before the bank moved on. */}
      {banker.sittingOut ? (
        <BackIn player={banker} actions={actions} />
      ) : (
        <EveryoneButton game={game} onClick={actions.openEveryone} />
      )}
      <ul className="grid grid-cols-3 gap-2.5">
        {others.map((p) => (
          <Tile key={p.id} game={game} player={p} disabled={disabled} actions={actions} />
        ))}
      </ul>
      <PassBank game={game} actions={actions} />
    </div>
  );
}

/** One phone for the whole table: every player has their own pair of buttons. */
function SharedTable({ game, disabled, actions, speech }: TableParts) {
  const { session } = game;
  const banker = session.players.find((p) => p.id === session.bankerId);
  return (
    <div className="flex flex-col gap-3">
      {banker && <BankerHead session={session} banker={banker} speech={speech} />}
      <EveryoneButton game={game} onClick={actions.openEveryone} />
      <ul className="mt-1 grid grid-cols-1 gap-3">
        {session.players
          .filter((p) => p.id !== session.bankerId)
          .map((p) => (
            <SharedRow key={p.id} game={game} player={p} disabled={disabled} actions={actions} />
          ))}
      </ul>
      <PassBank game={game} actions={actions} />
    </div>
  );
}

/** "2 of 3 in", or null between rounds. */
function progress(session: Session): string | null {
  const done = session.open.entries.length;
  return done > 0 ? `${done} of ${done + waitingFor(session).length} in` : null;
}

/** The banker next to their total, so there's room for everyone else underneath. */
function BankerHead({
  session,
  banker,
  speech,
  mine = false,
}: {
  session: Session;
  banker: Player;
  speech: string | null;
  mine?: boolean;
}) {
  const { mood, moment } = feelingOf(session, banker.id);
  return (
    <div className="flex items-end gap-4">
      <LiveCharacter
        mascot={banker.mascot}
        pose={mood}
        moment={moment}
        className="h-[clamp(8rem,22dvh,12rem)] shrink-0"
      />
      <div className="@container min-w-0 flex-1 pb-2">
        <div role="group" aria-label={mine ? 'Your total' : `${banker.name}'s total`} className="rotate-[-2deg]">
          <BigTotal cents={sessionBalances(session).get(banker.id) ?? 0} max={4.75} />
        </div>
        <div className="relative mt-2">
          {/* These make way for what the banker is saying. The total never does. */}
          <div className={cx('transition-opacity', speech && 'opacity-0')}>
            <p className="truncate font-display text-[min(1.5rem,12cqw)] leading-tight">
              {mine ? "You're the banker" : banker.name}
            </p>
            <p className="leading-tight font-bold">
              {progress(session) ?? (mine ? 'Yours adds up by itself.' : 'Banker. Adds up by itself.')}
            </p>
          </div>
          <Bubble line={speech} tail="left" className="absolute inset-0 flex max-w-60 items-center" />
        </div>
      </div>
    </div>
  );
}

/** You, as large as life, and the number that matters. */
function Hero({
  session,
  player,
  speech,
  left,
  right,
}: {
  session: Session;
  player: Player;
  speech: string | null;
  left: ReactNode;
  right: ReactNode;
}) {
  const { mood, moment } = feelingOf(session, player.id);
  // The long arm comes up behind the number and waves over it.
  const pose = mood === 'normal' && characterFor(player.mascot).id === 'cat' ? 'long' : mood;
  return (
    <div className="@container flex flex-1 flex-col items-center justify-center">
      <div role="group" aria-label="Your total" className="relative z-1 -mb-1 rotate-[-2deg] short:-mb-2">
        <BigTotal cents={sessionBalances(session).get(player.id) ?? 0} max={6} />
      </div>
      {/* As big as the space that's left, so the buttons below never need scrolling. */}
      <div className="relative max-h-76 min-h-22 w-full flex-1 short:min-h-18">
        {/* They step aside for what they're saying. */}
        <div
          className={cx('absolute inset-0 transition-transform min-[360px]:translate-x-(--aside)')}
          style={{ '--aside': speech ? '10%' : '0%' } as CSSProperties}
        >
          <LiveCharacter
            mascot={player.mascot}
            pose={pose}
            moment={moment}
            className={cx('size-full', !left && 'max-[359px]:w-2/3')}
          />
        </div>
        <div className="absolute bottom-1.5 left-0">{left}</div>
        <div className="absolute right-0 bottom-3 rotate-3">{right}</div>
        {/*
         * It may cover how the last round went, but not the button under that. If it doesn't fit, they
         * keep quiet. A layer of its own, because a flex item is measured before it has its final height.
         */}
        <div className="pointer-events-none absolute inset-0 z-1 [container-type:size]">
          <Bubble
            line={speech}
            tail="downRight"
            className={cx(
              'mt-1.5 w-[min(9.75rem,43%)] max-[359px]:hidden',
              left !== null && '[@container(max-height:111px)]:hidden',
            )}
          />
        </div>
      </div>
    </div>
  );
}

/** What someone's place at the table needs to show, whichever shape it has. */
function usePlace({ game, player, actions }: Omit<Parts, 'disabled'> & { player: Player }) {
  const { session, access, room } = game;
  const isBanker = player.id === session.bankerId;
  const canRun = canRunRounds(access);
  const { mood, moment } = feelingOf(session, player.id);
  return {
    isBanker,
    entry: session.open.entries.find((e) => e.playerId === player.id),
    mood,
    /** Put these on their picture to have it react. */
    reaction: useReaction(moment, mood),
    total: sessionBalances(session).get(player.id) ?? 0,
    offline: room !== null && !room.online.includes(player.id),
    /** Enter their result for them. */
    enter:
      canRun && !isBanker && !player.sittingOut
        ? () => actions.openResult({ roundId: session.open.id, playerId: player.id })
        : null,
    /** Deal them back in. */
    returnToTable:
      canRun && player.sittingOut
        ? () => actions.run({ type: 'setSittingOut', playerId: player.id, sittingOut: false })
        : null,
  };
}

/** Their bet, or how it went, or why they aren't playing. */
function Status({ player, place }: { player: Player; place: ReturnType<typeof usePlace> }) {
  const { entry, isBanker, offline, returnToTable } = place;
  return (
    <>
      {isBanker ? (
        <Tag className="bg-ink text-cream">Banker</Tag>
      ) : player.sittingOut ? (
        <span className="text-sm leading-tight font-bold">Sitting out</span>
      ) : entry ? (
        <ResultTag entry={entry} />
      ) : (
        <span className="text-sm font-bold whitespace-nowrap">Bet {formatCents(player.bet)}</span>
      )}
      {returnToTable && (
        <TextButton className="min-h-6 text-sm leading-none" onClick={returnToTable}>
          Back in
        </TextButton>
      )}
      {offline && <span className="text-xs">Disconnected</span>}
    </>
  );
}

/** Someone else, in the row along the top of a player's phone. */
function Seat({ disabled, ...rest }: Parts & { player: Player }) {
  const { game, player } = rest;
  const place = usePlace(rest);
  const inside = (
    <>
      <span
        key={place.reaction.key}
        className={cx('[--jump:10%]', place.reaction.className, (player.sittingOut || place.offline) && 'opacity-50')}
      >
        <Avatar mascot={player.mascot} mood={place.mood} banker={place.isBanker} />
      </span>
      <span className="mt-1.5 max-w-20 truncate text-sm leading-tight font-bold">{player.name}</span>
      <Money cents={place.total} signed plain className="text-lg leading-tight" />
      <Status player={player} place={place} />
    </>
  );
  const look = 'flex w-full flex-col items-center px-0.5 pt-1 text-center';
  return (
    <li className="min-w-18 shrink-0 first:ml-auto last:mr-auto">
      <Tappable
        look={look}
        label={`Enter ${player.name}'s result`}
        disabled={disabled && !place.entry}
        onTap={place.enter}
      >
        {inside}
      </Tappable>
    </li>
  );
}

/** Someone else on the banker's phone, big enough to tap for them. */
function Tile({ disabled, ...rest }: Parts & { player: Player }) {
  const { player } = rest;
  const place = usePlace(rest);
  return (
    <li
      className="inked blob @container min-w-0 overflow-hidden"
      style={{ backgroundColor: characterFor(player.mascot).color }}
    >
      <Tappable
        look="flex size-full flex-col items-center px-1 pt-2 pb-2 text-center"
        label={`Enter ${player.name}'s result`}
        disabled={disabled && !place.entry}
        onTap={place.enter}
      >
        <CharacterArt
          mascot={player.mascot}
          pose={place.mood}
          key={place.reaction.key}
          className={cx(
            'h-18 [--jump:10%]',
            place.reaction.className,
            (player.sittingOut || place.offline) && 'opacity-40',
          )}
        />
        <span className="mt-1 w-full truncate text-sm leading-tight font-bold">{player.name}</span>
        <Money
          cents={place.total}
          signed
          plain
          // Totals with cents need smaller letters to fit.
          className={cx('leading-tight', Math.abs(place.total) < 100_00 ? 'text-2xl' : 'text-[min(1.5rem,18cqw)]')}
        />
        <Status player={player} place={place} />
      </Tappable>
    </li>
  );
}

function Tappable({
  look,
  label,
  disabled,
  onTap,
  children,
}: {
  look: string;
  label: string;
  disabled: boolean;
  onTap: (() => void) | null;
  children: ReactNode;
}) {
  if (!onTap) return <div className={look}>{children}</div>;
  return (
    <button type="button" disabled={disabled} className={look} aria-label={label} onClick={onTap}>
      {children}
    </button>
  );
}

function SharedRow({ disabled, ...rest }: Parts & { player: Player }) {
  const { game, player, actions } = rest;
  const { session } = game;
  const place = usePlace(rest);
  const { entry } = place;
  const roundId = session.open.id;
  const pick = (outcome: Outcome) =>
    actions.run({ type: 'setResults', roundId, results: [{ playerId: player.id, outcome, times: 1 }] });
  const look = 'inked blob-sm chunky min-h-12 font-display text-2xl leading-none disabled:opacity-45';

  return (
    <li className="inked blob p-3" style={{ backgroundColor: characterFor(player.mascot).color }}>
      <div className="flex items-center gap-3">
        <CharacterArt
          mascot={player.mascot}
          pose={place.mood}
          key={place.reaction.key}
          className={cx('h-17 shrink-0', place.reaction.className, player.sittingOut && 'opacity-40')}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-xl leading-tight">{player.name}</p>
          <Money cents={place.total} signed plain className="text-3xl leading-tight" />
        </div>
        {player.sittingOut ? (
          <div className="grid justify-items-end">
            <Status player={player} place={place} />
          </div>
        ) : (
          <BetChip player={player} next={entry !== undefined} onClick={() => actions.openBet(player.id)} />
        )}
      </div>
      {entry ? (
        <button
          type="button"
          className="mt-2.5 inked blob-sm w-full bg-cream py-1.5 font-display text-xl leading-tight"
          onClick={place.enter ?? undefined}
          aria-label={`${player.name}: ${resultLabel(entry)}. Change`}
        >
          {resultLabel(entry)}
        </button>
      ) : (
        !player.sittingOut && (
          <div className="mt-2.5 mb-1 grid grid-cols-[1fr_1fr_auto] gap-2.5">
            <button
              type="button"
              disabled={disabled}
              className={cx(look, 'bg-lose')}
              aria-label={`${player.name} lost`}
              onClick={() => pick('lost')}
            >
              Lost
            </button>
            <button
              type="button"
              disabled={disabled}
              className={cx(look, 'bg-win')}
              aria-label={`${player.name} won`}
              onClick={() => pick('won')}
            >
              Won
            </button>
            <button
              type="button"
              disabled={disabled}
              className={cx(look, 'bg-cream px-3 text-lg')}
              aria-label={`More results for ${player.name}`}
              onClick={place.enter ?? undefined}
            >
              More
            </button>
          </div>
        )
      )}
    </li>
  );
}

function ResultTag({ entry }: { entry: RoundEntry }) {
  const amount = entryAmount(entry);
  return (
    <Tag className={cx('whitespace-nowrap', amount > 0 && 'bg-win', amount < 0 && 'bg-lose')}>{resultLabel(entry)}</Tag>
  );
}

/** Finish the round for everyone at once. */
function EveryoneButton({ game, onClick }: { game: Game; onClick: () => void }) {
  return (
    <Button block disabled={waitingFor(game.session).length === 0} onClick={onClick}>
      {isMidRound(game.session) ? 'Same result for everyone else' : 'Same result for everyone'}
    </Button>
  );
}

/** Move the bank, between rounds. */
function PassBank({ game, actions, onDone }: { game: Game; actions: Actions; onDone?: () => void }) {
  const { session } = game;
  const [choosing, setChoosing] = useState(false);
  const nextId = session.bankerId ? nextInSeat(session.players, session.bankerId) : undefined;
  const next = session.players.find((p) => p.id === nextId);

  if (isMidRound(session)) return null;
  return (
    <div className="grid grid-cols-1 gap-3.5">
      <Button
        variant="secondary"
        className="min-w-0"
        disabled={!next}
        onClick={() => {
          onDone?.();
          actions.run({ type: 'passBank' });
        }}
      >
        <span className="truncate">Pass the bank to {next?.name ?? '…'}</span>
      </Button>
      <TextButton className="-mt-1 text-sm" onClick={() => setChoosing(true)}>
        Choose another banker
      </TextButton>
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
                className="inked blob flex w-full items-center gap-3 px-3 py-1.5 text-left"
                style={{ backgroundColor: characterFor(p.mascot).color }}
              >
                <CharacterArt mascot={p.mascot} className="h-14" />
                <span className="min-w-0 flex-1 truncate font-display text-xl">{p.name}</span>
                {p.id === session.bankerId && <Tag className="bg-ink text-cream">Banker</Tag>}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}
