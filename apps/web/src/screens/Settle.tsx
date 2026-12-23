import { useCallback, useState } from 'react';
import {
  formatCents,
  formatMobile,
  hasResults,
  isMidRound,
  sessionBalances,
  settle,
  waitingFor,
  type Player,
  type Session,
  type Transfer,
} from '@whochng/core';
import { PayNowForm, PayNowQr } from '../PayNow';
import type { Game } from '../lib/game';
import { resultsImage, shareImage } from '../lib/images';
import { useImage } from '../lib/useImage';
import { Avatar, Button, Card, ConfirmSheet, Money, Sheet, cx } from '../ui';

/** Plain-text summary to paste into the group chat. */
export function summaryText(session: Session): string {
  const names = new Map(session.players.map((p) => [p.id, p.name]));
  const balances = [...sessionBalances(session)].sort((a, b) => b[1] - a[1]);
  const payments = settle(sessionBalances(session));
  const lines = [
    `WhoChng? · ${session.rounds.length} ${session.rounds.length === 1 ? 'round' : 'rounds'}`,
    '',
    ...balances.map(([id, cents]) => `${names.get(id)}: ${formatCents(cents, { signed: true })}`),
    '',
    payments.length === 0 ? 'Everyone is even. Huat ah!' : 'To settle:',
    ...payments.map((t) => `${names.get(t.from)} → ${names.get(t.to)} ${formatCents(t.amount)}`),
  ];
  return lines.join('\n');
}

type OpenSheet =
  | { name: 'pay'; from: string; to: string }
  /** `thenPay` returns to that payment's QR once the number is saved. */
  | { name: 'number'; playerId: string; thenPay?: { from: string; to: string } }
  | { name: 'share' };

export function Settle({
  game,
  onEndGame,
  onToast,
}: {
  game: Game;
  /** null in a room: it isn't one person's to clear, and expires by itself. */
  onEndGame: (() => void) | null;
  onToast: (message: string) => void;
}) {
  const { session, access, payNow, room } = game;
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const close = useCallback(() => setSheet(null), []);
  const balances = sessionBalances(session);
  const players = new Map(session.players.map((p) => [p.id, p]));
  const ranked = [...session.players].sort((a, b) => (balances.get(b.id) ?? 0) - (balances.get(a.id) ?? 0));
  const me = access.meId;
  const isMine = (t: Transfer) => t.from === me || t.to === me;
  // On your own phone, the payments you're part of come first.
  const payments = settle(balances).sort((a, b) => Number(isMine(b)) - Number(isMine(a)));

  // Looked up live, so an open QR follows the amount if a round is fixed meanwhile.
  const paying = sheet?.name === 'pay' ? payments.find((t) => t.from === sheet.from && t.to === sheet.to) : undefined;
  const payTo = paying && players.get(paying.to);
  const payMobile = paying && payNow.numbers[paying.to];
  const numberFor = sheet?.name === 'number' ? players.get(sheet.playerId) : undefined;
  const myNumber = me ? payNow.numbers[me] : undefined;

  return (
    <div className="grid grid-cols-1 gap-4">
      <Card>
        <h2 className="mb-2 font-display text-xl font-extrabold">Who pays whom</h2>
        {payments.length === 0 ? (
          <p className="py-3 text-center text-ink-soft">
            {hasResults(session) ? 'Everyone is even. Huat ah!' : 'Play a round first.'}
          </p>
        ) : (
          <ul className="grid gap-2">
            {payments.map((t) => (
              <PaymentRow
                key={`${t.from}-${t.to}`}
                payment={t}
                from={players.get(t.from)!}
                to={players.get(t.to)!}
                me={me}
                hasNumber={payNow.numbers[t.to] !== undefined}
                onShowQr={() => setSheet({ name: 'pay', from: t.from, to: t.to })}
                onAddNumber={() => setSheet({ name: 'number', playerId: t.to, thenPay: { from: t.from, to: t.to } })}
              />
            ))}
          </ul>
        )}
        {payments.length > 0 && (
          <p className="mt-3 text-center text-xs text-ink-soft">
            {payments.length === 1 ? '1 payment settles' : `${payments.length} payments settle`} everything.{' '}
            {isMidRound(session)
              ? `Still waiting for ${waitingFor(session)
                  .map((p) => p.name)
                  .join(', ')}, so this may change.`
              : 'Pay after the last round, because this changes as you play.'}
          </p>
        )}
      </Card>

      {room && me && (
        <Card>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold">Your PayNow number</h2>
              <p className="text-sm text-ink-soft">
                {myNumber ? formatMobile(myNumber) : 'Add it so people who owe you get a QR.'}
              </p>
            </div>
            <Button
              variant="secondary"
              className="min-h-10 px-4 text-base"
              onClick={() => setSheet({ name: 'number', playerId: me })}
            >
              {myNumber ? 'Change' : 'Add'}
            </Button>
          </div>
        </Card>
      )}

      <Card className="px-2 py-1">
        <h2 className="px-2 pt-2 font-display text-xl font-extrabold">Final totals</h2>
        <ol aria-label="Final totals" className="divide-y divide-line">
          {ranked.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 px-2 py-2.5">
              <span className="tabular w-5 text-center font-display font-bold text-ink-soft">{i + 1}</span>
              <Avatar mascot={p.mascot} size="sm" />
              <span className="flex-1 truncate font-semibold">{p.name}</span>
              <Money cents={balances.get(p.id) ?? 0} signed className="text-lg" />
            </li>
          ))}
        </ol>
      </Card>

      <div className={cx('grid gap-3', onEndGame ? 'grid-cols-2' : 'grid-cols-1')}>
        <Button
          variant="gold"
          className="text-base"
          onClick={() => setSheet({ name: 'share' })}
          disabled={!hasResults(session)}
        >
          Share results
        </Button>
        {onEndGame && (
          <Button variant="secondary" className="text-base" onClick={() => setConfirmEnd(true)}>
            End game
          </Button>
        )}
      </div>

      <Sheet
        open={paying !== undefined && payTo !== undefined && payMobile !== undefined}
        onClose={close}
        title={paying ? payTitle(paying, players, me) : ''}
      >
        {paying && payTo && payMobile && (
          <>
            <PayNowQr payment={paying} to={payTo} mobile={payMobile} showing={payTo.id === me} onToast={onToast} />
            {!room && (
              <Button
                variant="ghost"
                block
                className="mt-1 text-base"
                onClick={() =>
                  setSheet({ name: 'number', playerId: payTo.id, thenPay: { from: paying.from, to: paying.to } })
                }
              >
                Change {payTo.name}'s number
              </Button>
            )}
          </>
        )}
      </Sheet>

      <Sheet
        open={numberFor !== undefined}
        onClose={close}
        title={numberFor?.id === me ? 'Your PayNow number' : `${numberFor?.name}'s PayNow number`}
      >
        {numberFor && (
          <div className="grid grid-cols-1 gap-3 pb-2">
            <PayNowForm
              key={numberFor.id}
              current={payNow.numbers[numberFor.id]}
              mine={numberFor.id === me}
              onSave={(mobile) => payNow.save(numberFor.id, mobile)}
              onDone={(mobile) =>
                setSheet(mobile && sheet?.name === 'number' && sheet.thenPay ? { name: 'pay', ...sheet.thenPay } : null)
              }
            />
            <p className="text-sm text-ink-soft">
              {room
                ? 'Only people who owe you can see it. It is deleted with the room, a day after the last activity.'
                : 'It stays on this phone and is deleted when you end the game.'}
            </p>
          </div>
        )}
      </Sheet>

      <Sheet open={sheet?.name === 'share'} onClose={close} title="Share results">
        {sheet?.name === 'share' && <ShareResults session={session} onToast={onToast} />}
      </Sheet>

      <ConfirmSheet
        open={confirmEnd}
        title="End this game?"
        body="The game will be cleared from this phone. Share the results first so nobody 'forgets' what they owe."
        confirmLabel="End game"
        danger
        onConfirm={() => onEndGame?.()}
        onClose={() => setConfirmEnd(false)}
      />
    </div>
  );
}

function payTitle(payment: Transfer, players: Map<string, Player>, me: string | null): string {
  const name = (id: string) => players.get(id)?.name ?? '';
  if (payment.to === me) return `${name(payment.from)} pays you`;
  if (payment.from === me) return `Pay ${name(payment.to)}`;
  return `${name(payment.from)} pays ${name(payment.to)}`;
}

function PaymentRow({
  payment,
  from,
  to,
  me,
  hasNumber,
  onShowQr,
  onAddNumber,
}: {
  payment: Transfer;
  from: Player;
  to: Player;
  /** null when one phone is shared, so everyone settles up on it. */
  me: string | null;
  hasNumber: boolean;
  onShowQr: () => void;
  onAddNumber: () => void;
}) {
  const shared = me === null;
  const action =
    from.id === me ? (
      hasNumber ? (
        <Button className="min-h-10 px-4 text-base" onClick={onShowQr}>
          Pay with PayNow
        </Button>
      ) : (
        <p className="text-sm text-ink-soft">{to.name} hasn't added a PayNow number yet.</p>
      )
    ) : shared || to.id === me ? (
      <Button
        variant="secondary"
        className="min-h-10 px-4 text-base"
        aria-label={shared ? `PayNow QR for ${from.name} to pay ${to.name}` : undefined}
        onClick={hasNumber ? onShowQr : onAddNumber}
      >
        {hasNumber || shared ? 'Show PayNow QR' : 'Add your PayNow number'}
      </Button>
    ) : null;

  return (
    <li className={cx('rounded-2xl bg-paper p-2 ring-1', action && !shared ? 'ring-2 ring-gold' : 'ring-line')}>
      <div className="flex items-center gap-2">
        <Avatar mascot={from.mascot} size="sm" />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate font-bold">{from.id === me ? 'You' : from.name}</span>
          <span className="block truncate text-sm text-ink-soft">
            {from.id === me ? 'pay' : 'pays'} {to.id === me ? 'you' : to.name}
          </span>
        </span>
        <Money cents={payment.amount} className="text-xl text-imperial" />
        <span aria-hidden className="text-ink-soft">
          →
        </span>
        <Avatar mascot={to.mascot} size="sm" />
      </div>
      {action && <div className="mt-2 grid grid-cols-1 text-center">{action}</div>}
    </li>
  );
}

function ShareResults({ session, onToast }: { session: Session; onToast: (message: string) => void }) {
  const image = useImage(useCallback(() => resultsImage(session), [session]));

  const share = async () => {
    if (!image) return;
    const outcome = await shareImage(image.blob, 'whochng-results.png');
    if (outcome === 'saved') onToast('Image saved');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText(session));
      onToast('Copied! Paste it in the group chat.');
    } catch {
      onToast("Couldn't copy on this browser");
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3 pb-2">
      <div className="grid min-h-48 place-items-center">
        {image ? (
          <img src={image.url} alt="Final totals and who pays whom" className="max-h-[52dvh] rounded-2xl" />
        ) : (
          <p className="text-ink-soft">Making the image…</p>
        )}
      </div>
      <Button variant="gold" block disabled={!image} onClick={share}>
        Share image
      </Button>
      <Button variant="secondary" block onClick={copy}>
        Copy as text
      </Button>
    </div>
  );
}
