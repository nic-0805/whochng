import { useState } from 'react';
import { canRemove, rulesAccess, type Player } from '@whochng/core';
import { CharacterArt, characterFor } from '../characters';
import { QrCode } from '../QrCode';
import { SeatForm } from '../SeatForm';
import type { Game, RoomInfo } from '../lib/game';
import { inviteLink } from '../lib/rooms';
import { usePageColor } from '../lib/usePageColor';
import { BottomBar, Button, Card, ConfirmSheet, Screen, ScreenHeader, Sheet, Tag, TextButton, cx } from '../ui';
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
  const me = session.players.find((p) => p.id === access.meId);
  usePageColor(characterFor(me?.mascot ?? '').color);
  const waiting = room.phase === 'lobby';
  const host = session.players.find((p) => p.id === room.hostId);
  const enough = session.players.length >= 2;
  const run = async (action: Parameters<RoomInfo['act']>[0]) => {
    const problem = await room.act(action);
    if (problem) onToast(problem);
  };

  return (
    <Screen className="pb-28">
      <ScreenHeader title={waiting ? 'Waiting room' : 'Players & rules'} onBack={onBack} />

      <div className="grid grid-cols-1 gap-4">
        <InviteCard code={room.code} onToast={onToast} />

        <section>
          <h2 className="mb-2 font-display text-2xl leading-none">Players ({session.players.length})</h2>
          <ul className="grid grid-cols-3 gap-2.5">
            {session.players.map((p) => (
              <PlayerTile
                key={p.id}
                player={p}
                online={room.online.includes(p.id)}
                tags={[
                  p.id === access.meId && 'You',
                  p.id === room.hostId && 'Host',
                  p.id === session.bankerId && 'Banker',
                  p.sittingOut && 'Sitting out',
                  !room.online.includes(p.id) && 'Disconnected',
                ].filter((tag) => tag !== false)}
                isMe={p.id === access.meId}
                onManage={access.isHost || p.id === access.meId ? () => setSelected(p) : null}
              />
            ))}
          </ul>
          {!access.isHost && host && !room.online.includes(host.id) && (
            <p className="mt-3 text-center">
              {host.name} is disconnected.{' '}
              <TextButton onClick={() => run({ type: 'claimHost' })}>Take over as host</TextButton>
            </p>
          )}
        </section>

        <Card>
          <div className="flex items-start gap-3">
            <div className="flex-1">
              <h2 className="font-display text-xl leading-tight">House rules</h2>
              <p className="mt-1 text-sm text-ink-soft">{rulesSummary(session)}</p>
            </div>
            {rulesAccess(access) !== 'none' && (
              <Button variant="secondary" small onClick={() => setRulesOpen(true)}>
                Edit
              </Button>
            )}
          </div>
        </Card>
      </div>

      <BottomBar>
        {!waiting ? (
          <Button block onClick={onDone}>
            Back to the table
          </Button>
        ) : access.isHost ? (
          <Button block disabled={!enough} onClick={() => run({ type: 'startGame' })}>
            {enough ? 'Start the game' : 'Waiting for someone to join…'}
          </Button>
        ) : (
          <p className="py-3 text-center font-display text-xl">Waiting for {host?.name ?? 'the host'} to start…</p>
        )}
      </BottomBar>

      <RulesSheet open={rulesOpen} onClose={() => setRulesOpen(false)} game={game} />
      <PlayerSheet game={game} room={room} player={selected} onClose={() => setSelected(null)} onToast={onToast} />
    </Screen>
  );
}

/** Everyone who's here, standing around. */
function PlayerTile({
  player,
  online,
  tags,
  isMe,
  onManage,
}: {
  player: Player;
  online: boolean;
  tags: string[];
  isMe: boolean;
  onManage: (() => void) | null;
}) {
  return (
    <li
      className="animate-pop inked blob flex min-w-0 flex-col items-center px-1 pt-2 pb-1.5 text-center"
      style={{ backgroundColor: characterFor(player.mascot).color }}
    >
      <CharacterArt mascot={player.mascot} className={cx('h-22', !online && 'opacity-40')} />
      <p className="mt-1 w-full truncate font-display text-lg leading-tight">{player.name}</p>
      <div className="flex flex-1 flex-wrap content-start justify-center gap-1 py-0.5">
        {tags.map((tag) => (
          <Tag key={tag} className="text-xs">
            {tag}
          </Tag>
        ))}
      </div>
      {onManage && (
        <TextButton
          className="text-sm"
          aria-label={isMe ? 'Edit your name and character' : `Manage ${player.name}`}
          onClick={onManage}
        >
          {isMe ? 'Edit' : 'Manage'}
        </TextButton>
      )}
    </li>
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
    <Card className="flex items-center gap-4">
      <QrCode
        text={link}
        label={`QR code to join room ${code}`}
        className="blob-sm size-28 shrink-0 border-3 border-ink"
      />
      <div className="min-w-0 flex-1">
        <p className="font-bold">Room code</p>
        <p className="font-display text-5xl leading-none tracking-wide">{code}</p>
        <Button small className="mt-2.5 mb-1" onClick={share}>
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
                <Button variant="quiet" small block onClick={() => setConfirming(player)}>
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
