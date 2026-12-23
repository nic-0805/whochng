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
import { CharacterArt, LiveCharacter, characterFor, moodFor } from '../characters';
import type { Game } from '../lib/game';
import { resultsImage, shareImage } from '../lib/images';
import { useImage } from '../lib/useImage';
import { Avatar, Button, Card, ConfirmSheet, Money, Sheet, Tag, cx } from '../ui';
import { AwardsButton } from './Awards';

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
  onAwards,
  onToast,
}: {
  game: Game;
  /** null in a room: it isn't one person's to clear, and expires by itself. */
  onEndGame: (() => void) | null;
  onAwards: () => void;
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
      <AwardsButton session={session} onOpen={onAwards} />
      <section>
        <h2 className="mb-3 rotate-[-1.5deg] font-display text-4xl leading-none">Who pays whom</h2>
        {payments.length === 0 ? (
          <Card className="grid justify-items-center text-center">
            <LiveCharacter mascot="koi" pose={hasResults(session) ? 'win' : 'normal'} className="h-32" />
            <p className="mt-2 font-bold">
              {hasResults(session) ? 'Everyone is even. Huat ah!' : 'Play a round first.'}
            </p>
          </Card>
        ) : (
          <ul className="grid grid-cols-1 gap-3">
            {payments.map((t) => (
              <PaymentCard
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
          <p className="mt-2.5 text-center text-sm">
            {payments.length === 1 ? '1 payment settles' : `${payments.length} payments settle`} everything.{' '}
            {isMidRound(session)
              ? `Still waiting for ${waitingFor(session)
                  .map((p) => p.name)
                  .join(', ')}, so this may change.`
              : 'Pay after the last round, because this changes as you play.'}
          </p>
        )}
      </section>

      {room && me && (
        <Card>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-xl leading-tight">Your PayNow number</h2>
              <p className="text-sm text-ink-soft">
                {myNumber ? formatMobile(myNumber) : 'Add it so people who owe you get a QR.'}
              </p>
            </div>
            <Button variant="secondary" small onClick={() => setSheet({ name: 'number', playerId: me })}>
              {myNumber ? 'Change' : 'Add'}
            </Button>
          </div>
        </Card>
      )}

      <Card className="px-3 pt-3 pb-1.5">
        <h2 className="mb-1 px-1 font-display text-2xl leading-none">Final totals</h2>
        <ol aria-label="Final totals" className="divide-y-2 divide-line">
          {ranked.map((p, i) => (
            <li key={p.id} className="flex items-center gap-3 px-1 py-2">
              <span className="tabular w-4 text-center font-display">{i + 1}</span>
              <Avatar mascot={p.mascot} mood={moodFor(balances.get(p.id))} size="sm" />
              <span className="min-w-0 flex-1 truncate text-lg font-bold">{p.name}</span>
              <Money cents={balances.get(p.id) ?? 0} signed className="text-2xl" />
            </li>
          ))}
        </ol>
      </Card>

      <div className={cx('grid gap-3', onEndGame ? 'grid-cols-2' : 'grid-cols-1')}>
        <Button onClick={() => setSheet({ name: 'share' })} disabled={!hasResults(session)}>
          Share results
        </Button>
        {onEndGame && (
          <Button variant="secondary" onClick={() => setConfirmEnd(true)}>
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
                variant="quiet"
                small
                block
                className="mt-1"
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

/** The two of them, face to face, each on their own colour. */
function PaymentCard({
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
        <Button block onClick={onShowQr}>
          Pay with PayNow
        </Button>
      ) : (
        <p className="text-center text-sm">{to.name} hasn't added a PayNow number yet.</p>
      )
    ) : shared || to.id === me ? (
      <Button
        variant={shared ? 'secondary' : 'primary'}
        small={shared}
        block
        aria-label={shared ? `PayNow QR for ${from.name} to pay ${to.name}` : undefined}
        onClick={hasNumber ? onShowQr : onAddNumber}
      >
        {hasNumber || shared ? 'Show PayNow QR' : 'Add your PayNow number'}
      </Button>
    ) : null;

  const amount = formatCents(payment.amount);
  const [left, right] = [characterFor(from.mascot).color, characterFor(to.mascot).color];
  return (
    <li className="inked blob overflow-hidden">
      <div
        className="relative flex justify-between px-3 pt-2"
        style={{
          backgroundImage: `linear-gradient(105deg, ${left} calc(50% - 2px), var(--color-ink) calc(50% - 2px) calc(50% + 2px), ${right} calc(50% + 2px))`,
        }}
      >
        <Side mascot={from.mascot} pose="lose" label={from.id === me ? 'You pay' : `${from.name} pays`} />
        <span
          className="outlined absolute inset-x-0 top-9 text-center font-display leading-none text-sun"
          style={{ fontSize: `${Math.min(3, 13 / amount.length)}rem` }}
          data-text={amount}
        >
          {amount}
        </span>
        <Side mascot={to.mascot} pose="win" label={to.id === me ? 'You get' : `${to.name} gets`} />
      </div>
      {action && <div className="border-t-[3.5px] border-ink bg-cream px-3 pt-2.5 pb-3.5">{action}</div>}
    </li>
  );
}

function Side({ mascot, pose, label }: { mascot: string; pose: 'win' | 'lose'; label: string }) {
  return (
    <div className="grid w-[46%] justify-items-center">
      <CharacterArt mascot={mascot} pose={pose} className="h-28" />
      <Tag className="mt-1 mb-2 max-w-full truncate text-base">{label}</Tag>
    </div>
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
          <img src={image.url} alt="Final totals and who pays whom" className="inked blob max-h-[52dvh]" />
        ) : (
          <p className="text-ink-soft">Making the image…</p>
        )}
      </div>
      <Button block disabled={!image} onClick={share}>
        Share image
      </Button>
      <Button variant="secondary" block onClick={copy}>
        Copy as text
      </Button>
    </div>
  );
}
