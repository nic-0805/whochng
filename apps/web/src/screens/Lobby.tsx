import { useState } from 'react';
import { canRemove, rulesAccess, type Player } from '@whochng/core';
import { QrCode } from '../QrCode';
import { SeatForm } from '../SeatForm';
import type { Game, RoomInfo } from '../lib/game';
import { inviteLink } from '../lib/rooms';
import { Avatar, BottomBar, Button, Card, ConfirmSheet, ScreenHeader, Sheet, cx } from '../ui';
import { RulesSheet, rulesSummary } from './RulesSheet';

/** The waiting room before the game, and the "Players & rules" page during it. */
export function Lobby({
  game,
  room,
  onDone,
  onBack,
  onToast,
}: {
  game: Game;
  room: RoomInfo;
  onDone: () => void;
  onBack: () => void;
  onToast: (message: string) => void;
}) {
  const { session, access } = game;
  const [rulesOpen, setRulesOpen] = useState(false);
  const [selected, setSelected] = useState<Player | null>(null);
  const waiting = room.phase === 'lobby';
  const host = session.players.find((p) => p.id === room.hostId);
  const enough = session.players.length >= 2;
  const run = async (action: Parameters<RoomInfo['act']>[0]) => {
    const problem = await room.act(action);
    if (problem) onToast(problem);
  };

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
      <ScreenHeader title={waiting ? 'Waiting room' : 'Players & rules'} onBack={onBack} />

      <div className="grid grid-cols-1 gap-4">
        <InviteCard code={room.code} onToast={onToast} />

        <Card>
          <h2 className="font-display text-xl font-bold">Players ({session.players.length})</h2>
          <ul className="divide-y divide-line">
            {session.players.map((p) => {
              const online = room.online.includes(p.id);
              const tags = [
                p.id === access.meId && 'You',
                p.id === room.hostId && 'Host',
                p.id === session.bankerId && 'Banker',
                p.sittingOut && 'Sitting out',
                !online && 'Disconnected',
              ].filter(Boolean);
              const manageable = access.isHost || p.id === access.meId;
              return (
                <li key={p.id} className="flex items-center gap-3 py-2.5">
                  <span className={cx('relative', !online && 'opacity-50')}>
                    <Avatar mascot={p.mascot} ring={p.id === session.bankerId} />
                    <span
                      aria-hidden
                      className={cx(
                        'absolute right-0 bottom-0 size-3.5 rounded-full ring-2 ring-cream',
                        online ? 'bg-win' : 'bg-ink-soft',
                      )}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg font-bold">{p.name}</p>
                    <p className="text-sm text-ink-soft">{tags.join(' · ')}</p>
                  </div>
                  {manageable && (
                    <button
                      type="button"
                      className="rounded-full px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-black/5"
                      aria-label={p.id === access.meId ? 'Edit your name and mascot' : `Manage ${p.name}`}
                      onClick={() => setSelected(p)}
                    >
                      {p.id === access.meId ? 'Edit' : 'Manage'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {!access.isHost && host && !room.online.includes(host.id) && (
            <p className="mt-2 border-t border-line pt-3 text-sm text-ink-soft">
              {host.name} is disconnected.{' '}
              <button
                type="button"
                className="font-semibold text-imperial underline"
                onClick={() => run({ type: 'claimHost' })}
              >
                Take over as host
              </button>
            </p>
          )}
        </Card>

        <Card>
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <h2 className="font-display text-xl font-bold">House rules</h2>
              <p className="mt-1 text-sm text-ink-soft">{rulesSummary(session)}</p>
            </div>
            {rulesAccess(access) !== 'none' && (
              <Button variant="secondary" className="min-h-10 px-4 text-base" onClick={() => setRulesOpen(true)}>
                Edit
              </Button>
            )}
          </div>
        </Card>
      </div>

      <BottomBar>
        {!waiting ? (
          <Button variant="gold" block onClick={onDone}>
            Back to the table
          </Button>
        ) : access.isHost ? (
          <Button variant="gold" block disabled={!enough} onClick={() => run({ type: 'startGame' })}>
            {enough ? 'Start the game' : 'Waiting for someone to join…'}
          </Button>
        ) : (
          <p className="py-3 text-center font-semibold text-cream">Waiting for {host?.name ?? 'the host'} to start…</p>
        )}
      </BottomBar>

      <RulesSheet open={rulesOpen} onClose={() => setRulesOpen(false)} game={game} />
      <PlayerSheet game={game} room={room} player={selected} onClose={() => setSelected(null)} onToast={onToast} />
    </main>
  );
}

function InviteCard({ code, onToast }: { code: string; onToast: (message: string) => void }) {
  const link = inviteLink(code);
  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: 'WhoChng?', text: `Join my WhoChng? room ${code}`, url: link });
      } else {
        await navigator.clipboard.writeText(link);
        onToast('Invite link copied');
      }
    } catch (error) {
      // Closing the share menu isn't a problem worth mentioning.
      if ((error as Error).name !== 'AbortError') onToast(`Share this link: ${link}`);
    }
  };

  return (
    <Card className="flex items-center gap-4 border-2 border-gold">
      <QrCode text={link} label={`QR code to join room ${code}`} className="size-28 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold tracking-widest text-gold-deep uppercase">Room code</p>
        <p className="font-display text-4xl font-extrabold tracking-widest">{code}</p>
        <Button variant="secondary" className="mt-2 min-h-10 px-4 text-base" onClick={share}>
          Share invite
        </Button>
      </div>
    </Card>
  );
}

/** Change your own look, or (as host) hand over hosting or remove someone. */
function PlayerSheet({
  game,
  room,
  player,
  onClose,
  onToast,
}: {
  game: Game;
  room: RoomInfo;
  player: Player | null;
  onClose: () => void;
  onToast: (message: string) => void;
}) {
  const [confirming, setConfirming] = useState<Player | null>(null);
  const { session, access } = game;
  const isMe = player?.id === access.meId;
  const hasPlayed = session.rounds.some(
    (r) => r.round.bankerId === player?.id || r.round.entries.some((e) => e.playerId === player?.id),
  );
  const run = async (action: Parameters<RoomInfo['act']>[0]) => {
    const problem = await room.act(action);
    if (problem) onToast(problem);
    onClose();
  };

  return (
    <>
      <Sheet
        open={player !== null && confirming === null}
        onClose={onClose}
        title={isMe ? 'Your seat' : (player?.name ?? '')}
      >
        {player && (
          <div className="grid grid-cols-1 gap-3 pb-2">
            {isMe && (
              <SeatForm
                submitLabel="Save"
                initial={player}
                taken={session.players.filter((p) => p.id !== player.id).map((p) => p.mascot)}
                onSubmit={async (name, mascot) => {
                  const problem = await room.act({ type: 'updatePlayer', id: player.id, name, mascot });
                  if (!problem) onClose();
                  return problem;
                }}
              />
            )}
            {access.isHost && !isMe && (
              <Button variant="secondary" block onClick={() => run({ type: 'setHost', playerId: player.id })}>
                Make {player.name} the host
              </Button>
            )}
            {canRemove(access, player.id) &&
              (hasPlayed ? (
                <p className="text-center text-sm text-ink-soft">
                  {isMe ? "You've" : `${player.name} has`} played a round, so {isMe ? 'you' : 'they'} can't leave the
                  ledger. Sit out from the table instead.
                </p>
              ) : (
                <Button variant="ghost" block onClick={() => setConfirming(player)}>
                  {isMe ? 'Leave this room' : `Remove ${player.name}`}
                </Button>
              ))}
          </div>
        )}
      </Sheet>
      <ConfirmSheet
        open={confirming !== null}
        title={isMe ? 'Leave this room?' : `Remove ${confirming?.name}?`}
        body={isMe ? 'You can join again with the code.' : 'They can join again with the code.'}
        confirmLabel={isMe ? 'Leave' : 'Remove'}
        danger
        onConfirm={() => confirming && void run({ type: 'removePlayer', id: confirming.id })}
        onClose={() => {
          setConfirming(null);
          onClose();
        }}
      />
    </>
  );
}
