/** Game-specific building blocks: picking hands and bets. */
import { useState, type ReactNode } from 'react';
import {
  LOWEST_TOTAL,
  formatCents,
  parseDollars,
  totalIrrelevantAgainst,
  type BlackjackRules,
  type Cents,
  type Hand,
  type Player,
  type Seat,
  type SpecialKind,
} from '@whochng/core';
import { Avatar, Button, Money, Sheet, cx } from './ui';

export const SPECIAL_LABELS: Record<SpecialKind, string> = {
  banBan: 'Ban Ban',
  banLuck: 'Ban Luck',
  triple7: '777',
  fiveCard: '5 Card',
  fiveCard21: '5 Card 21',
};

const SPECIAL_ORDER: SpecialKind[] = ['banLuck', 'banBan', 'triple7', 'fiveCard', 'fiveCard21'];

export function sameHand(a: Hand | null, b: Hand): boolean {
  if (!a || a.kind !== b.kind) return false;
  return a.kind !== 'total' || (b.kind === 'total' && a.total === b.total);
}

/** Short label for a hand, for history and previews. */
export function handLabel(hand: Hand): string {
  switch (hand.kind) {
    case 'total':
      return String(hand.total);
    case 'normal':
      return 'Normal';
    case 'bust':
      return 'Bust';
    case 'run':
      return 'Ran';
    default:
      return SPECIAL_LABELS[hand.kind];
  }
}

function Chip({
  selected,
  onClick,
  children,
  tone = 'plain',
  wide = false,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  tone?: 'plain' | 'special' | 'bad';
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cx(
        'min-h-11 rounded-xl px-2 font-display text-base font-bold transition active:scale-95',
        wide && 'col-span-2',
        selected
          ? tone === 'special'
            ? 'bg-gold text-imperial-deep ring-2 ring-imperial'
            : tone === 'bad'
              ? 'bg-ink text-cream'
              : 'bg-imperial text-cream'
          : tone === 'special'
            ? 'bg-gold-soft/70 text-imperial-deep ring-1 ring-gold/70'
            : 'bg-paper text-ink ring-1 ring-line',
      )}
    >
      {children}
    </button>
  );
}

/** Buttons for every hand allowed under the house rules. */
export function HandPicker({
  value,
  onChange,
  rules,
  seat,
  bankerHand = null,
}: {
  value: Hand | null;
  onChange: (hand: Hand) => void;
  rules: BlackjackRules;
  seat: Seat;
  /** For players: the banker's hand, which decides whether totals matter. */
  bankerHand?: Hand | null;
}) {
  const lowStart = rules.allowStandUnderMin ? LOWEST_TOTAL : rules.minStand;
  const [showLow, setShowLow] = useState(value?.kind === 'total' && value.total < rules.minStand);
  const totalsMatter = seat === 'banker' || !bankerHand || !totalIrrelevantAgainst(bankerHand);
  const canRun = seat === 'player' ? rules.playerCanRun : rules.bankerCanRun;
  const specials = SPECIAL_ORDER.filter((kind) => rules.specials[kind].enabled);

  const totals = [];
  for (let t = rules.minStand; t <= 21; t++) totals.push(t);
  const lowTotals = [];
  for (let t = lowStart; t < rules.minStand; t++) lowTotals.push(t);

  return (
    <div className="grid gap-2">
      {totalsMatter ? (
        <>
          <div className="grid grid-cols-6 gap-1.5">
            {totals.map((t) => (
              <Chip
                key={t}
                selected={sameHand(value, { kind: 'total', total: t })}
                onClick={() => onChange({ kind: 'total', total: t })}
              >
                {t}
              </Chip>
            ))}
          </div>
          {lowTotals.length > 0 &&
            (showLow ? (
              <div className="grid grid-cols-6 gap-1.5">
                {lowTotals.map((t) => (
                  <Chip
                    key={t}
                    selected={sameHand(value, { kind: 'total', total: t })}
                    onClick={() => onChange({ kind: 'total', total: t })}
                  >
                    {t}
                  </Chip>
                ))}
              </div>
            ) : (
              <button
                type="button"
                className="justify-self-start text-sm font-semibold text-ink-soft underline"
                onClick={() => setShowLow(true)}
              >
                Under {rules.minStand}…
              </button>
            ))}
        </>
      ) : (
        <div className="grid grid-cols-3 gap-1.5">
          <Chip wide selected={sameHand(value, { kind: 'normal' })} onClick={() => onChange({ kind: 'normal' })}>
            Normal hand
          </Chip>
        </div>
      )}
      <div className="grid grid-cols-3 gap-1.5">
        {specials.map((kind) => (
          <Chip key={kind} tone="special" selected={sameHand(value, { kind })} onClick={() => onChange({ kind })}>
            {SPECIAL_LABELS[kind]}
          </Chip>
        ))}
        <Chip tone="bad" selected={sameHand(value, { kind: 'bust' })} onClick={() => onChange({ kind: 'bust' })}>
          Bust
        </Chip>
        {canRun && (
          <Chip tone="bad" selected={sameHand(value, { kind: 'run' })} onClick={() => onChange({ kind: 'run' })}>
            Run (15)
          </Chip>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

const QUICK_BETS: Cents[] = [100, 200, 500, 1000, 2000, 5000];

/** A player's bet, tappable when this person may change it. */
export function BetChip({
  player,
  bet = player.bet,
  locked = false,
  canBet = true,
  onClick,
}: {
  player: Player;
  bet?: Cents;
  locked?: boolean;
  /** False when tapping only offers sitting out, as for the banker looking at someone else. */
  canBet?: boolean;
  onClick: (() => void) | null;
}) {
  const look =
    'mt-0.5 inline-flex items-center gap-1 rounded-full bg-gold-soft/70 px-2.5 py-0.5 text-sm font-bold text-imperial-deep ring-1 ring-gold/60';
  const label = player.sittingOut ? (
    'Sitting out'
  ) : (
    <>
      Bet <Money cents={bet} />
    </>
  );
  if (!onClick) {
    return (
      <span className={cx(look, 'opacity-80')}>
        {label} {locked && !player.sittingOut && <span aria-label="locked">🔒</span>}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={look}
      aria-label={canBet ? `Change ${player.name}'s bet` : `Options for ${player.name}`}
    >
      {label} <span aria-hidden>{canBet ? '✎' : '⋯'}</span>
    </button>
  );
}

export function BetSheet({
  open,
  player,
  bet,
  rules,
  canBet = true,
  onSave,
  onSitOut,
  onClose,
}: {
  open: boolean;
  player: Player | undefined;
  bet: Cents;
  rules: BlackjackRules;
  /** The banker can sit someone out, but only you choose your own bet. */
  canBet?: boolean;
  onSave: (bet: Cents) => void;
  onSitOut?: ((sittingOut: boolean) => void) | undefined;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={canBet ? `${player?.name}'s bet` : (player?.name ?? '')}>
      {open && player && (
        <>
          {canBet && (
            <BetForm
              name={player.name}
              mascot={player.mascot}
              bet={bet}
              rules={rules}
              onSave={onSave}
              onClose={onClose}
            />
          )}
          {onSitOut && (
            <Button
              variant={canBet ? 'ghost' : 'secondary'}
              block
              className="mb-2 text-base"
              onClick={() => {
                onSitOut(!player.sittingOut);
                onClose();
              }}
            >
              {player.sittingOut ? 'Back in from the next round' : 'Sit out for now'}
            </Button>
          )}
        </>
      )}
    </Sheet>
  );
}

function BetForm({
  name,
  mascot,
  bet,
  rules,
  onSave,
  onClose,
}: {
  name: string;
  mascot: string;
  bet: Cents;
  rules: BlackjackRules;
  onSave: (bet: Cents) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(formatCents(bet).slice(1));
  const parsed = parseDollars(text);
  const tooLow = parsed !== null && (parsed <= 0 || parsed < rules.minBet);
  const tooHigh = parsed !== null && rules.maxBet !== null && parsed > rules.maxBet;
  const valid = parsed !== null && !tooLow && !tooHigh;
  const quick = QUICK_BETS.filter((b) => b >= rules.minBet && (rules.maxBet === null || b <= rules.maxBet));

  const save = (value: Cents) => {
    onSave(value);
    onClose();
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
        <Avatar mascot={mascot} size="lg" />
        <label className="flex flex-1 items-center rounded-2xl bg-paper px-4 ring-1 ring-line focus-within:ring-2 focus-within:ring-imperial">
          <span className="font-display text-3xl font-bold text-ink-soft">$</span>
          <input
            aria-label={`Bet for ${name}`}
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
