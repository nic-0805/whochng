import { useState } from 'react';
import {
  canFixRound,
  canRunRounds,
  type PlayerId,
  type ResultInput,
  type RoundEntry,
  type SessionAction,
} from '@whochng/core';
import { BetForm, ResultPad, resultLabel } from './game-ui';
import type { Game } from './lib/game';
import { Avatar, Button, Money, Sheet } from './ui';

export interface ResultTarget {
  roundId: string;
  playerId: PlayerId;
}

/** Enter, change or take back one person's result, in this round or a past one. */
export function ResultSheet({
  game,
  target,
  onClose,
  onError,
}: {
  game: Game;
  /** null when closed. */
  target: ResultTarget | null;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const player = game.session.players.find((p) => p.id === target?.playerId);
  const mine = player !== undefined && player.id === game.access.meId;
  return (
    <Sheet open={player !== undefined} onClose={onClose} title={mine ? 'Your result' : `${player?.name}'s result`}>
      {target && player && <ResultForm game={game} target={target} onClose={onClose} onError={onError} />}
    </Sheet>
  );
}

function ResultForm({
  game,
  target: { roundId, playerId },
  onClose,
  onError,
}: {
  game: Game;
  target: ResultTarget;
  onClose: () => void;
  onError: (message: string) => void;
}) {
  const { session, access } = game;
  const [changingBet, setChangingBet] = useState(false);
  const player = session.players.find((p) => p.id === playerId)!;
  const recorded = session.rounds.find((r) => r.id === roundId);
  const entries = recorded ? recorded.round.entries : session.open.entries;
  const entry: RoundEntry | undefined = entries.find((e) => e.playerId === playerId);
  const bet = entry?.bet ?? player.bet;
  const canFix = recorded ? canFixRound(access, recorded) : canRunRounds(access);

  const run = async (action: SessionAction) => {
    onClose();
    const problem = await game.dispatch(action);
    if (problem) onError(problem);
  };
  const save = (result: Omit<ResultInput, 'playerId'>) =>
    run({ type: 'setResults', roundId, results: [{ playerId, ...result }] });

  if (changingBet && entry) {
    return (
      <BetForm
        player={player}
        bet={bet}
        rules={session.rules}
        onSave={(next) => void save({ outcome: entry.outcome, times: entry.times, bet: next })}
        onDone={() => setChangingBet(false)}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 pb-2">
      <div className="flex items-center gap-3">
        <Avatar mascot={player.mascot} />
        <p className="flex-1 text-ink-soft">
          {recorded ? `Round ${recorded.number}` : 'This round'} · bet <Money cents={bet} className="text-ink" />
          {entry && <span className="block font-semibold text-ink">{resultLabel(entry)}</span>}
        </p>
        {recorded && entry && canFix && (
          <Button variant="secondary" className="min-h-10 px-4 text-base" onClick={() => setChangingBet(true)}>
            Change bet
          </Button>
        )}
      </div>
      <ResultPad bet={bet} rules={session.rules} onPick={(outcome, times) => void save({ outcome, times })} />
      {entry && (recorded ? canFix && entries.length > 1 : true) && (
        <Button
          variant="ghost"
          block
          className="text-base"
          onClick={() => run({ type: 'clearResult', roundId, playerId })}
        >
          {recorded ? "Wasn't playing this round" : 'Take this back'}
        </Button>
      )}
      {!entry && !recorded && canFix && playerId !== access.meId && (
        <Button
          variant="ghost"
          block
          className="text-base"
          onClick={() => run({ type: 'setSittingOut', playerId, sittingOut: true })}
        >
          {player.name} is sitting out
        </Button>
      )}
    </div>
  );
}
