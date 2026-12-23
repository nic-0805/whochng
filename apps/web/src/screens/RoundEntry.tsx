import { useMemo, useState } from 'react';
import { formatCents, resolveHand, totalIrrelevantAgainst, type Cents, type Hand, type PlayerId } from '@whochng/core';
import { newId } from '../lib/useLocalGame';
import { BetChip, BetSheet, HandPicker, handLabel } from '../game-ui';
import type { Game } from '../lib/game';
import { Avatar, Button, Card, Money, ScreenHeader, cx } from '../ui';

interface Draft {
  playerId: PlayerId;
  bet: Cents;
  hand: Hand | null;
  sittingOut: boolean;
}

/** The banker's screen for entering a round's results. Also used to edit a past round. */
export function RoundEntry({
  game,
  editRoundId,
  onDone,
  onCancel,
  onError,
}: {
  game: Game;
  editRoundId: string | null;
  onDone: (message: string) => void;
  onCancel: () => void;
  onError: (message: string) => void;
}) {
  const { session, dispatch } = game;
  // Kept for as long as this screen is open, so saving again after a dropped
  // connection can't record the same round twice.
  const [newRoundId] = useState(newId);
  const [saving, setSaving] = useState(false);
  const editing = editRoundId ? session.rounds.find((r) => r.id === editRoundId) : undefined;
  const bankerId = editing ? editing.round.bankerId : session.bankerId;
  const rules = editing ? editing.round.rules : session.rules;
  const roundNumber = editing ? editing.number : session.rounds.length + 1;
  const players = new Map(session.players.map((p) => [p.id, p]));
  const banker = bankerId ? players.get(bankerId) : undefined;

  const [bankerHand, setBankerHand] = useState<Hand | null>(editing?.round.bankerHand ?? null);
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    session.players
      .filter((p) => p.id !== bankerId)
      .map((p) => {
        const entry = editing?.round.entries.find((e) => e.playerId === p.id);
        return entry
          ? { playerId: p.id, bet: entry.bet, hand: entry.hand, sittingOut: false }
          : { playerId: p.id, bet: p.bet, hand: null, sittingOut: editing !== undefined || p.sittingOut };
      }),
  );
  const [betFor, setBetFor] = useState<PlayerId | null>(null);

  const update = (playerId: PlayerId, patch: Partial<Draft>) =>
    setDrafts((ds) => ds.map((d) => (d.playerId === playerId ? { ...d, ...patch } : d)));

  /** When the banker has a special or busts, players' exact totals stop mattering. */
  const chooseBankerHand = (hand: Hand) => {
    setBankerHand(hand);
    const irrelevant = totalIrrelevantAgainst(hand);
    setDrafts((ds) =>
      ds.map((d) => {
        if (irrelevant && (d.hand === null || d.hand.kind === 'total')) return { ...d, hand: { kind: 'normal' } };
        if (!irrelevant && d.hand?.kind === 'normal') return { ...d, hand: null };
        return d;
      }),
    );
  };

  const playing = drafts.filter((d) => !d.sittingOut);
  const results = useMemo(() => {
    const map = new Map<PlayerId, Cents>();
    if (!bankerHand) return map;
    for (const d of playing) if (d.hand) map.set(d.playerId, resolveHand(d.hand, bankerHand, d.bet, rules));
    return map;
  }, [bankerHand, playing, rules]);
  const bankerNet = -[...results.values()].reduce((a, b) => a + b, 0);
  const missing = playing.filter((d) => d.hand === null).length;
  const ready = bankerHand !== null && playing.length > 0 && missing === 0;

  const save = async () => {
    if (!ready || saving) return;
    setSaving(true);
    const entries = playing.map((d) => ({ playerId: d.playerId, bet: d.bet, hand: d.hand! }));
    const problem = await dispatch(
      editing
        ? { type: 'editRound', id: editing.id, at: Date.now(), bankerHand, entries }
        : { type: 'recordRound', id: newRoundId, at: Date.now(), bankerHand, entries },
    );
    setSaving(false);
    if (problem) return onError(problem);
    const outcome =
      bankerNet === 0 ? 'broke even' : `${bankerNet > 0 ? 'won' : 'lost'} ${formatCents(Math.abs(bankerNet))}`;
    onDone(`Round ${roundNumber} ${editing ? 'updated' : 'saved'} · ${banker?.name ?? 'Banker'} ${outcome}`);
  };

  const betDraft = drafts.find((d) => d.playerId === betFor);
  const betPlayer = betFor ? players.get(betFor) : undefined;

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-36">
      <ScreenHeader title={editing ? `Edit round ${roundNumber}` : `Round ${roundNumber}`} onBack={onCancel} />

      <div className="grid grid-cols-1 gap-3">
        <Card className="border-2 border-gold">
          <div className="mb-3 flex items-center gap-3">
            {banker && <Avatar mascot={banker.mascot} ring />}
            <div className="flex-1">
              <p className="text-xs font-bold tracking-widest text-gold-deep uppercase">Banker's hand</p>
              <p className="font-display text-xl font-extrabold">{banker?.name}</p>
            </div>
            {bankerHand && <Money cents={bankerNet} signed className="text-xl" />}
          </div>
          <HandPicker value={bankerHand} onChange={chooseBankerHand} rules={rules} seat="banker" />
        </Card>

        {drafts.map((d) => {
          const player = players.get(d.playerId);
          if (!player) return null;
          const result = results.get(d.playerId);
          return (
            <Card key={d.playerId} className={cx(d.sittingOut && 'opacity-70')}>
              <div className="flex items-center gap-3">
                <Avatar mascot={player.mascot} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-bold">{player.name}</p>
                  {!d.sittingOut && (
                    <BetChip
                      player={{ ...player, sittingOut: false }}
                      bet={d.bet}
                      onClick={() => setBetFor(d.playerId)}
                    />
                  )}
                </div>
                {!d.sittingOut && result !== undefined && (
                  <span className="text-right">
                    <Money cents={result} signed className="block text-xl" />
                    <span className="text-xs text-ink-soft">{d.hand && handLabel(d.hand)}</span>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => update(d.playerId, { sittingOut: !d.sittingOut })}
                  className="rounded-full px-2 py-1 text-sm font-semibold text-ink-soft hover:bg-black/5"
                >
                  {d.sittingOut ? 'Add back' : 'Sit out'}
                </button>
              </div>
              {!d.sittingOut && (
                <div className="mt-3">
                  <HandPicker
                    value={d.hand}
                    onChange={(hand) => update(d.playerId, { hand })}
                    rules={rules}
                    seat="player"
                    bankerHand={bankerHand}
                  />
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-imperial-deep via-imperial-deep/95 to-transparent px-4 pt-8">
        <div className="mx-auto grid max-w-md gap-2">
          <p className="text-center text-sm font-semibold text-cream/85" aria-live="polite">
            {!bankerHand
              ? "Tap the banker's hand first"
              : playing.length === 0
                ? 'Everyone is sitting out'
                : missing > 0
                  ? `${missing} ${missing === 1 ? 'hand' : 'hands'} left to enter`
                  : 'All hands in. Check and save!'}
          </p>
          <Button variant="gold" block className="min-h-14 text-xl" disabled={!ready || saving} onClick={save}>
            {saving ? 'Saving…' : editing ? 'Save changes' : `Save round ${roundNumber}`}
          </Button>
        </div>
      </div>

      <BetSheet
        open={betDraft !== undefined && betPlayer !== undefined}
        player={betPlayer}
        bet={betDraft?.bet ?? 0}
        rules={rules}
        onSave={(bet) => betFor && update(betFor, { bet })}
        onClose={() => setBetFor(null)}
      />
    </main>
  );
}
