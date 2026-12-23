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
import { Avatar, Button, Money, Sheet, cx } from './ui';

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
    'grid min-h-20 place-content-center rounded-3xl px-2 text-center font-display transition active:scale-[0.97] disabled:opacity-40';
  const small =
    'grid min-h-14 place-content-center rounded-2xl px-1 text-center font-display leading-tight transition active:scale-95 disabled:opacity-40';
  const amount = (sign: string) => (bet === null ? times > 1 && `${times}x` : `${sign}${formatCents(bet * times)}`);
  const options = payouts(rules);

  return (
    <div className="grid grid-cols-1 gap-2">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={disabled} onClick={() => pick('lost')} className={cx(big, 'bg-ink text-cream')}>
          <span className="text-2xl font-extrabold">Lost</span>
          <span className="tabular text-base font-semibold opacity-80">{amount('-')}</span>
        </button>
        <button type="button" disabled={disabled} onClick={() => pick('won')} className={cx(big, 'bg-win text-white')}>
          <span className="text-2xl font-extrabold">Won</span>
          <span className="tabular text-base font-semibold opacity-90">{amount('+')}</span>
        </button>
      </div>
      <div className="grid auto-cols-fr grid-flow-col gap-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => pick('draw')}
          className={cx(small, 'bg-paper ring-1 ring-line')}
        >
          <span className="text-base font-bold">Draw</span>
          <span className="font-sans text-xs text-ink-soft">or ran</span>
        </button>
        {options.map((option) => {
          const selected = option.times === times;
          return (
            <button
              key={option.times}
              type="button"
              disabled={disabled}
              aria-pressed={selected}
              onClick={() => setTimes(selected ? 1 : option.times)}
              className={cx(
                small,
                selected ? 'bg-gold text-imperial-deep ring-2 ring-imperial' : 'bg-gold-soft/60 ring-1 ring-gold/60',
              )}
            >
              <span className="text-base font-bold">{option.times}x</span>
              {option.hands.map((kind) => (
                <span key={kind} className="font-sans text-xs whitespace-nowrap text-ink-soft">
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
  const look =
    'inline-flex min-h-8 items-center gap-1 rounded-full bg-gold-soft/70 px-3 text-sm font-bold text-imperial-deep ring-1 ring-gold/60';
  const label = (
    <>
      {next ? 'Next bet' : 'Bet'} <Money cents={player.bet} />
    </>
  );
  if (!onClick) return <span className={cx(look, 'opacity-80')}>{label}</span>;
  return (
    <button type="button" onClick={onClick} className={look} aria-label={`Change ${player.name}'s bet`}>
      {label} <span className="font-semibold underline">Change</span>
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
              variant="ghost"
              block
              className="mb-2 text-base"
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
        <label className="flex flex-1 items-center rounded-2xl bg-paper px-4 ring-1 ring-line focus-within:ring-2 focus-within:ring-imperial">
          <span className="font-display text-3xl font-bold text-ink-soft">$</span>
          <input
            aria-label={`Bet for ${player.name}`}
            inputMode="decimal"
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="tabular w-full bg-transparent py-3 pl-1 font-display text-3xl font-bold outline-none"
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
              'min-h-11 rounded-xl font-display text-lg font-bold ring-1',
              amount === bet ? 'bg-imperial text-cream ring-imperial' : 'bg-paper ring-line',
            )}
          >
            {formatCents(amount)}
          </button>
        ))}
      </div>
      <p className="min-h-5 text-sm text-lose">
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
