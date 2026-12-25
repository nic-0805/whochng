import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { sessionAwards, type Award, type Player, type Session } from '@whochng/core';
import { CharacterArt, LiveCharacter, characterFor } from '../characters';
import { AWARD_LINES } from '../characters/lines';
import { TROPHIES, Trophy } from '../characters/trophies';
import type { Game } from '../lib/game';
import { awardsImage, shareImage } from '../lib/images';
import { useImage } from '../lib/useImage';
import { usePageColor } from '../lib/usePageColor';
import { Bubble, Button, Card, Screen, Tag, TextButton, cx } from '../ui';

const STAGE = '#3a2154';

/**
 * The end of the night. One award at a time: lights off, the trophy, then a spotlight on whoever it is.
 * The biggest winner comes last. After that, everything in one list to share.
 */
export function Awards({ game, onDone, onToast }: { game: Game; onDone: () => void; onToast: (m: string) => void }) {
  // The show goes on with what was true when it started, even if somebody fixes a round meanwhile.
  const [night, setNight] = useState(game.session);
  const [step, setStep] = useState(0);
  const show = sessionAwards(night).reverse();
  const award = show[step];

  if (!award) {
    return (
      <AllAwards
        game={game}
        onDone={onDone}
        onToast={onToast}
        onReplay={() => {
          setNight(game.session);
          setStep(0);
        }}
      />
    );
  }
  return (
    <Reveal
      key={step}
      award={award}
      winner={playerIn(night, award)}
      isMe={award.playerId === game.access.meId}
      number={step + 1}
      total={show.length}
      onBack={() => (step === 0 ? onDone() : setStep(step - 1))}
      onNext={() => setStep(step + 1)}
      onSkip={() => setStep(show.length)}
    />
  );
}

function playerIn(session: Session, award: Award): Player {
  return session.players.find((p) => p.id === award.playerId)!;
}

/** What moves, and when, is in index.css. Nothing here waits for it, so a screen reader hears it all at once. */
function Reveal({
  award,
  winner,
  isMe,
  number,
  total,
  onBack,
  onNext,
  onSkip,
}: {
  award: Award;
  winner: Player;
  isMe: boolean;
  number: number;
  total: number;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
}) {
  usePageColor(STAGE);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  const { mood } = TROPHIES[award.id];
  const corner = 'inked blob-sm min-h-10 bg-cream px-3 font-bold';
  return (
    <main className="safe-top safe-bottom @container relative isolate mx-auto flex min-h-dvh max-w-md flex-col overflow-x-clip px-4">
      <div
        aria-hidden
        className="spotlight fixed inset-0 -z-10"
        style={{ '--light': characterFor(winner.mascot).color } as CSSProperties}
      />
      <div className="flex items-center justify-between">
        <button type="button" className={corner} onClick={onBack}>
          Back
        </button>
        <Tag className="text-base">
          Award {number} of {total}
        </Tag>
        <button type="button" className={corner} onClick={onSkip}>
          Skip
        </button>
      </div>

      <h1
        ref={title}
        tabIndex={-1}
        className="z-10 mt-4 short:mt-2.5 rotate-[-2deg] text-center outline-none"
        aria-label={award.title}
      >
        <span
          className="outlined animate-pop font-display leading-[1.02] text-balance text-sun"
          style={{ fontSize: 'min(3.25rem, 12cqw, 8.5dvh)' }}
          data-text={award.title}
        >
          {award.title}
        </span>
      </h1>

      <div className="relative min-h-40 flex-1">
        <span
          aria-hidden
          className="suspense absolute inset-y-0 left-0 grid w-[64%] place-items-center font-display text-[12rem] leading-none text-cream"
        >
          ?
        </span>
        <div className="revealed absolute inset-x-0 bottom-1 h-[min(94%,20rem)] pr-[30%]">
          <LiveCharacter
            mascot={winner.mascot}
            pose={mood}
            className={cx('size-full', mood === 'win' && 'show-jump', mood === 'lose' && 'show-splat')}
          />
        </div>
        <Trophy award={award.id} live className="absolute right-0 bottom-1 w-[34%] max-w-36" />
        <div
          className="revealed absolute right-0 bottom-2 flex h-[min(94%,20rem)] w-[38%] items-start justify-end"
          style={{ '--reveal': '2s' } as CSSProperties}
        >
          <Bubble line={AWARD_LINES[award.id]} tail="downLeft" />
        </div>
      </div>

      <div className="relative mb-3">
        <p
          aria-hidden
          className="suspense-words absolute inset-0 grid place-items-center font-display text-3xl text-cream"
        >
          And it goes to…
        </p>
        <div className="revealed inked blob bg-cream px-4 py-2.5 text-center">
          <p className="flex items-center justify-center gap-2">
            <span className="min-w-0 truncate font-display text-3xl leading-tight">{winner.name}</span>
            {isMe && <Tag className="shrink-0 rotate-3 bg-sun">That's you!</Tag>}
          </p>
          <p className="text-lg leading-snug text-balance">{award.reason}</p>
        </div>
      </div>
      <Button block className="revealed mb-1.5" onClick={onNext}>
        {number === total ? 'See all the awards' : 'Next award'}
      </Button>
    </main>
  );
}

function AllAwards({
  game,
  onDone,
  onToast,
  onReplay,
}: {
  game: Game;
  onDone: () => void;
  onToast: (message: string) => void;
  onReplay: () => void;
}) {
  const { session, access } = game;
  const face = session.players.find((p) => p.id === (access.meId ?? session.bankerId));
  usePageColor(characterFor(face?.mascot ?? '').color);
  const awards = sessionAwards(session);
  const image = useImage(useCallback(() => awardsImage(session), [session]));

  const share = async () => {
    if (!image) return;
    const outcome = await shareImage(image.blob, 'whochng-awards.png');
    if (outcome === 'saved') onToast('Image saved');
  };

  return (
    <Screen className="pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <h1 className="mt-1 mb-4 rotate-[-1.5deg] font-display text-4xl leading-none">Tonight's awards</h1>
      {awards.length === 0 ? (
        <Card className="mb-4 grid justify-items-center text-center">
          <LiveCharacter mascot="goat" className="h-32" />
          <p className="mt-2 font-bold">No awards yet. Somebody has to win something first.</p>
        </Card>
      ) : (
        <ol className="mb-5 grid grid-cols-1 gap-3">
          {awards.map((award) => (
            <AwardRow key={award.id} award={award} winner={playerIn(session, award)} />
          ))}
        </ol>
      )}
      <div className="mt-auto grid gap-3">
        {awards.length > 0 && (
          <Button block disabled={!image} onClick={share}>
            Share awards
          </Button>
        )}
        <Button variant="secondary" block onClick={onDone}>
          Back to Settle up
        </Button>
        {awards.length > 0 && (
          <TextButton className="justify-self-center" onClick={onReplay}>
            Show them again
          </TextButton>
        )}
      </div>
    </Screen>
  );
}

/** As tall as the row, whatever that is, and cut off at the sides. */
const FILL = 'absolute top-0 left-1/2 aspect-square h-full -translate-x-1/2';

function AwardRow({ award, winner }: { award: Award; winner: Player }) {
  return (
    <li className="inked blob flex overflow-hidden bg-cream">
      <span
        className="relative w-20 shrink-0 overflow-hidden border-r-[3.5px] border-ink"
        style={{ backgroundColor: characterFor(winner.mascot).color }}
      >
        <CharacterArt mascot={winner.mascot} pose={TROPHIES[award.id].mood} faceOnly className={FILL} />
      </span>
      <div className="min-w-0 flex-1 self-center py-2 pr-1 pl-3">
        <h2 className="font-display text-xl leading-none text-balance">{award.title}</h2>
        <p className="mt-1 truncate text-lg leading-tight font-bold">{winner.name}</p>
        <p className="text-sm leading-tight text-ink-soft">{award.reason}</p>
      </div>
      <Trophy award={award.id} className="mr-2.5 w-14 shrink-0 self-center" />
    </li>
  );
}

/** The way in, from the Settle up page. Shows the trophies, not who gets them. */
export function AwardsButton({ session, onOpen }: { session: Session; onOpen: () => void }) {
  const awards = sessionAwards(session);
  if (awards.length === 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="inked blob chunky mt-1 flex w-full items-center gap-2 py-1.5 pr-3 pl-4 text-left text-cream"
      style={{ backgroundColor: STAGE }}
    >
      <span className="min-w-0 flex-1">
        <span className="block font-display text-2xl leading-none text-sun">Tonight's awards</span>{' '}
        <span className="mt-1 block leading-tight">
          {awards.length === 1 ? '1 award' : `${awards.length} awards`}. See who kena.
        </span>
      </span>
      {awards.slice(0, 2).map((award, i) => (
        <Trophy
          key={award.id}
          award={award.id}
          className={cx('w-11 shrink-0', i > 0 && 'rotate-6 max-[360px]:hidden')}
        />
      ))}
    </button>
  );
}
