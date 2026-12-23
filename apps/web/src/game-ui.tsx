/** Game-specific building blocks: tapping results and choosing bets. */
import { useEffect, useState } from 'react';
import {
  entryAmount,
  formatCents,
  parseDollars,
  payouts,
  type Cents,
  type HouseRules,
  type Outcome,
  type Player,
  type RoundEntry,
  type SpecialKind,
} from '@whochng/core';
import { Avatar, Button, Money, Sheet, cx, inputLook } from './ui';

export const SPECIAL_LABELS: Record<SpecialKind, string> = {
  banLuck: 'Ban Luck',
  banBan: 'Ban Ban',
  triple7: '777',
  fiveCard: '5 Card',
  fiveCard21: '5 Card 21',
};

/** "Won $10", "Lost $5", "Draw" */
export function resultLabel(entry: Omit<RoundEntry, 'playerId'>): string {
  if (entry.outcome === 'draw') return 'Draw';
  return `${entry.outcome === 'won' ? 'Won' : 'Lost'} ${formatCents(Math.abs(entryAmount(entry)))}`;
}

/**
 * How did it go? One tap for a normal round. For a special hand, tap its payout first
 * and the two big buttons change to match.
 *
 * The payout stays chosen after a tap. The buttons are live until the room answers, so going
 * back to 1x would turn the second half of a double tap into a different result.
 */
export function ResultPad({
  bet,
  rules,
  disabled = false,
  onPick,
}: {
  /** null when it's for several people with different bets. */
  bet: Cents | null;
  rules: HouseRules;
  disabled?: boolean;
  onPick: (outcome: Outcome, times: number) => void;
}) {
  const [times, setTimes] = useState(1);
  const pick = (outcome: Outcome) => onPick(outcome, outcome === 'draw' ? 1 : times);
  const big =
    'inked chunky grid min-h-18 short:min-h-16 place-content-center px-2 font-display leading-none disabled:opacity-45';
  const small =
    'inked blob-sm grid min-h-16 short:min-h-14 place-content-center px-0.5 text-center font-display text-xl leading-none transition active:scale-95 disabled:opacity-45';
  const amount = (sign: string) => (bet === null ? times > 1 && `${times}x` : `${sign}${formatCents(bet * times)}`);

  return (
    <div className="grid grid-cols-1 gap-4 short:gap-3">
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={disabled}
          onClick={() => pick('lost')}
          className={cx(big, 'rotate-[-1deg] rounded-[24px_30px_20px_28px] bg-lose')}
        >
          <span className="text-4xl">Lost</span>
          <span className="tabular mt-1 font-sans text-lg leading-none font-bold">{amount('-')}</span>
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => pick('won')}
          className={cx(big, 'rotate-[1deg] rounded-[30px_22px_30px_20px] bg-win')}
        >
          <span className="text-4xl">Won</span>
          <span className="tabular mt-1 font-sans text-lg leading-none font-bold">{amount('+')}</span>
        </button>
      </div>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        <button type="button" disabled={disabled} onClick={() => pick('draw')} className={cx(small, 'bg-cream')}>
          Draw
          <span className="mt-1 font-sans text-xs leading-none">or ran</span>
        </button>
        {payouts(rules).map((option) => {
          const selected = option.times === times;
          return (
            <button
              key={option.times}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => setTimes(selected ? 1 : option.times)}
              className={cx(small, selected ? 'scale-105 bg-sun' : 'bg-cream')}
            >
              {option.times}x
              {option.hands.map((kind) => (
                <span key={kind} className="mt-1 font-sans text-xs leading-none whitespace-nowrap">
                  {SPECIAL_LABELS[kind]}
                </span>
              ))}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * True for a moment after a round ends. The last tap opens the next round straight away, and
 * a finger tapping twice shouldn't land in it.
 */
export function useJustFinished(openRoundId: string): boolean {
  const [settledId, setSettledId] = useState(openRoundId);
  useEffect(() => {
    const timer = setTimeout(() => setSettledId(openRoundId), 1200);
    return () => clearTimeout(timer);
  }, [openRoundId]);
  return settledId !== openRoundId;
}

// ---------------------------------------------------------------------------

const QUICK_BETS: Cents[] = [100, 200, 500, 1000, 2000, 5000];

/** A player's bet, tappable when this person may change it. */
export function BetChip({
  player,
  next = false,
  onClick,
}: {
  player: Player;
  /** This round's result is in, so the bet is for the next one. */
  next?: boolean;
  onClick: (() => void) | null;
}) {
  const look = 'inked blob-sm inline-grid justify-items-center bg-cream px-3 py-1.5 leading-tight';
  const label = (
    <span className="font-bold whitespace-nowrap">
      {next ? 'Next bet' : 'Bet'} <Money cents={player.bet} className="text-lg" />
    </span>
  );
  if (!onClick) return <span className={look}>{label}</span>;
  return (
    <button type="button" onClick={onClick} className={look} aria-label={`Change ${player.name}'s bet`}>
      {label}
      <span className="text-sm underline underline-offset-2">Change</span>
    </button>
  );
}

export function BetSheet({
  player,
  rules,
  onSave,
  onSitOut,
  onClose,
}: {
  /** null when closed. */
  player: Player | null;
  rules: HouseRules;
  onSave: (bet: Cents) => void;
  onSitOut: (() => void) | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={player !== null} onClose={onClose} title={`${player?.name}'s bet`}>
      {player && (
        <>
          <BetForm player={player} bet={player.bet} rules={rules} onSave={onSave} onDone={onClose} />
          {onSitOut && (
            <Button
              variant="quiet"
              small
              block
              className="mb-1"
              onClick={() => {
                onSitOut();
                onClose();
              }}
            >
              Sit out for now
            </Button>
          )}
        </>
      )}
    </Sheet>
  );
}

export function BetForm({
  player,
  bet,
  rules,
  onSave,
  onDone,
}: {
  player: Player;
  bet: Cents;
  rules: HouseRules;
  onSave: (bet: Cents) => void;
  onDone: () => void;
}) {
  const [text, setText] = useState(formatCents(bet).slice(1));
  const parsed = parseDollars(text);
  const tooLow = parsed !== null && (parsed <= 0 || parsed < rules.minBet);
  const tooHigh = parsed !== null && rules.maxBet !== null && parsed > rules.maxBet;
  const valid = parsed !== null && !tooLow && !tooHigh;
  const quick = QUICK_BETS.filter((b) => b >= rules.minBet && (rules.maxBet === null || b <= rules.maxBet));

  const save = (value: Cents) => {
    onSave(value);
    onDone();
  };

  return (
    <form
      className="grid grid-cols-1 gap-4 pb-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) save(parsed);
      }}
    >
      <div className="flex items-center gap-3">
        <Avatar mascot={player.mascot} size="lg" />
        <label className={cx(inputLook, 'flex flex-1 items-center')}>
          <span className="font-display text-4xl">$</span>
          <input
            aria-label={`Bet for ${player.name}`}
            inputMode="decimal"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="tabular w-full bg-transparent py-2 pl-1 font-display text-4xl outline-none"
          />
        </label>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {quick.map((amount) => (
          <button
            key={amount}
            type="button"
            onClick={() => save(amount)}
            className={cx(
              'inked blob-sm min-h-12 font-display text-xl transition active:scale-95',
              amount === bet ? 'bg-sun' : 'bg-paper',
            )}
          >
            {formatCents(amount)}
          </button>
        ))}
      </div>
      <p className="min-h-5 text-sm font-bold text-lose-deep">
        {parsed === null && text.trim() !== '' && 'Enter an amount like 5 or 2.50'}
        {tooLow && `Minimum bet is ${formatCents(Math.max(rules.minBet, 1))}`}
        {tooHigh && rules.maxBet !== null && `Maximum bet is ${formatCents(rules.maxBet)}`}
      </p>
      <Button type="submit" block disabled={!valid}>
        Set bet
      </Button>
    </form>
  );
}
