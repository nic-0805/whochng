import { useState } from 'react';
import {
  formatCents,
  parseDollars,
  rulesAccess,
  type BlackjackRules,
  type Session,
  type SpecialKind,
} from '@whochng/core';
import { SPECIAL_LABELS } from '../game-ui';
import type { Game } from '../lib/game';
import { Button, Sheet, Stepper, Toggle } from '../ui';

const SPECIAL_ORDER: SpecialKind[] = ['banLuck', 'banBan', 'triple7', 'fiveCard', 'fiveCard21'];

const SPECIAL_HINTS: Record<SpecialKind, string> = {
  banLuck: 'Ace + 10, J, Q or K',
  banBan: 'Two aces',
  triple7: 'Three 7s',
  fiveCard: '5 cards, 21 or under',
  fiveCard21: '5 cards, exactly 21 (extra rule)',
};

/** One line summary of the house rules, e.g. "Ban Luck 2x · 777 7x · Run at 15 · Min bet $1". */
export function rulesSummary(session: Session): string {
  const { rules, settings } = session;
  const parts = SPECIAL_ORDER.filter((k) => rules.specials[k].enabled).map(
    (k) => `${SPECIAL_LABELS[k]} ${rules.specials[k].multiplier}x`,
  );
  if (rules.playerCanRun) parts.push('Run at 15');
  if (rules.bankerCanRun) parts.push('Banker can run');
  parts.push(rules.allowStandUnderMin ? `Can stand under ${rules.minStand}` : `Stand on ${rules.minStand}+`);
  parts.push(`Min bet ${formatCents(rules.minBet)}`);
  if (rules.maxBet !== null) parts.push(`Max ${formatCents(rules.maxBet)}`);
  if (settings.autoRotateEvery !== null) parts.push(`Bank rotates every ${settings.autoRotateEvery}`);
  return parts.join(' · ');
}

export function RulesSheet({ open, onClose, game }: { open: boolean; onClose: () => void; game: Game }) {
  return (
    <Sheet open={open} onClose={onClose} title={rulesAccess(game.access) === 'bets' ? 'Bet limits' : 'House rules'}>
      {open && <RulesForm game={game} onClose={onClose} />}
    </Sheet>
  );
}

function RulesForm({ game, onClose }: { game: Game; onClose: () => void }) {
  const { session, dispatch } = game;
  // In a room, a banker who isn't the host only controls the bet limits.
  const everything = rulesAccess(game.access) === 'all';
  const [rules, setRules] = useState<BlackjackRules>(session.rules);
  const [rotate, setRotate] = useState<number | null>(session.settings.autoRotateEvery);
  const [minBetText, setMinBetText] = useState(formatCents(session.rules.minBet).slice(1));
  const [maxBetText, setMaxBetText] = useState(
    session.rules.maxBet === null ? '' : formatCents(session.rules.maxBet).slice(1),
  );
  const [error, setError] = useState<string | null>(null);

  const setSpecial = (kind: SpecialKind, patch: Partial<BlackjackRules['specials'][SpecialKind]>) =>
    setRules((r) => ({ ...r, specials: { ...r.specials, [kind]: { ...r.specials[kind], ...patch } } }));

  const save = async () => {
    const minBet = parseDollars(minBetText);
    const maxBet = maxBetText.trim() === '' ? null : parseDollars(maxBetText);
    if (minBet === null) return setError('Minimum bet should look like 1 or 0.50');
    if (maxBetText.trim() !== '' && maxBet === null)
      return setError('Maximum bet should look like 50, or leave it empty');
    let problem = await dispatch({ type: 'setRules', rules: { ...rules, minBet, maxBet } });
    if (!problem && rotate !== session.settings.autoRotateEvery) {
      problem = await dispatch({ type: 'setSettings', settings: { autoRotateEvery: rotate } });
    }
    if (problem) return setError(problem);
    onClose();
  };

  return (
    <div className="grid grid-cols-1 gap-5 pb-2">
      {session.rounds.length > 0 && (
        <p className="rounded-2xl bg-gold-soft/60 p-3 text-sm">
          Changes apply from the next round. Rounds already played keep the rules they were played with.
        </p>
      )}

      {everything && (
        <>
          <section>
            <h3 className="mb-1 font-display text-lg font-bold">Special hands</h3>
            <ul className="divide-y divide-line">
              {SPECIAL_ORDER.map((kind) => (
                <li key={kind} className="flex items-center gap-2">
                  <div className="flex-1">
                    <Toggle
                      label={SPECIAL_LABELS[kind]}
                      hint={SPECIAL_HINTS[kind]}
                      checked={rules.specials[kind].enabled}
                      onChange={(enabled) => setSpecial(kind, { enabled })}
                    />
                  </div>
                  {rules.specials[kind].enabled && (
                    <Stepper
                      label={`${SPECIAL_LABELS[kind]} multiplier`}
                      value={rules.specials[kind].multiplier}
                      min={1}
                      max={20}
                      format={(v) => `${v}x`}
                      onChange={(multiplier) => setSpecial(kind, { multiplier })}
                    />
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="mb-1 font-display text-lg font-bold">Running and standing</h3>
            <Toggle
              label="Players can run at 15"
              hint="On their first 2 cards, walk away with no win or loss"
              checked={rules.playerCanRun}
              onChange={(playerCanRun) => setRules((r) => ({ ...r, playerCanRun }))}
            />
            <Toggle
              label="Banker can run at 15"
              hint="Extra rule: the whole round is cancelled"
              checked={rules.bankerCanRun}
              onChange={(bankerCanRun) => setRules((r) => ({ ...r, bankerCanRun }))}
            />
            <div className="flex items-center justify-between py-2.5">
              <span className="font-semibold">Minimum to stand</span>
              <Stepper
                label="minimum to stand"
                value={rules.minStand}
                min={12}
                max={21}
                onChange={(minStand) => setRules((r) => ({ ...r, minStand }))}
              />
            </div>
            <Toggle
              label={`Can stand under ${rules.minStand}`}
              hint="Extra rule: low totals count like any other"
              checked={rules.allowStandUnderMin}
              onChange={(allowStandUnderMin) => setRules((r) => ({ ...r, allowStandUnderMin }))}
            />
          </section>
        </>
      )}

      <section>
        {everything && <h3 className="mb-2 font-display text-lg font-bold">Bets and banker</h3>}
        <div className="grid grid-cols-2 gap-3">
          <MoneyInput label="Min bet" value={minBetText} onChange={setMinBetText} />
          <MoneyInput label="Max bet" placeholder="No max" value={maxBetText} onChange={setMaxBetText} />
        </div>
        {everything && (
          <>
            <Toggle
              label="Pass the bank automatically"
              hint={rotate === null ? 'Off: pass it yourselves' : `After every ${rotate} rounds`}
              checked={rotate !== null}
              onChange={(on) => setRotate(on ? 5 : null)}
            />
            {rotate !== null && (
              <div className="flex items-center justify-between pb-2">
                <span className="font-semibold">Rounds per banker</span>
                <Stepper label="rounds per banker" value={rotate} min={1} max={50} onChange={setRotate} />
              </div>
            )}
          </>
        )}
      </section>

      {error && <p className="text-sm text-lose">{error}</p>}
      <Button block onClick={save}>
        Save rules
      </Button>
    </div>
  );
}

function MoneyInput({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="grid gap-1">
      <span className="text-sm font-semibold text-ink-soft">{label}</span>
      <span className="flex items-center rounded-2xl bg-paper px-3 ring-1 ring-line focus-within:ring-2 focus-within:ring-imperial">
        <span className="font-display font-bold text-ink-soft">$</span>
        <input
          inputMode="decimal"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="tabular min-h-11 w-full bg-transparent pl-1 font-display text-lg font-bold outline-none"
        />
      </span>
    </label>
  );
}
