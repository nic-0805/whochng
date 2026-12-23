/**
 * The twelve characters. Everyone at the table is one of them.
 *
 * They're drawn in code, so they stay sharp at any size, weigh next to nothing, and can pull a
 * different face for every result. The rest of the app calls a player's choice their "mascot".
 */
import { useState, type CSSProperties } from 'react';
import type { Cents } from '@whochng/core';
import { ART, type Pose } from './art';
import { INK } from './draw';
import { wobble } from './wobble';

export type CharacterId = keyof typeof ART;
export type Mood = Exclude<Pose, 'long'>;

export interface Character {
  id: CharacterId;
  name: string;
  /** Their whole personality in one line. */
  line: string;
  /** Their colour. Your phone turns this colour too. */
  color: string;
  /** Where the face is: left, top and size of a square on the canvas. */
  face: Square;
  /** For those who don't lose standing up. */
  faceLosing?: Square;
}

type Square = [x: number, y: number, size: number];

export const CHARACTERS: readonly Character[] = [
  {
    id: 'cat',
    name: 'Long Arm Cat',
    line: "Cannot stop waving. Doctor also don't know why.",
    color: '#f7b52c',
    face: [62, 18, 180],
  },
  {
    id: 'orange',
    name: 'Sweaty Orange',
    line: 'Came in a pair. The other one never text back.',
    color: '#7cc7e8',
    face: [34, 74, 232],
  },
  {
    id: 'back',
    name: 'Back Half',
    line: 'Front half of the lion went home already.',
    color: '#ff8fb6',
    face: [6, 92, 176],
  },
  {
    id: 'koi',
    name: 'Legs Koi',
    line: 'Brings fortune. Also brings legs.',
    color: '#53b89a',
    face: [50, 78, 196],
    faceLosing: [62, 112, 196],
  },
  {
    id: 'eight',
    name: 'Belly Eight',
    line: 'Lucky number. Unlucky posture.',
    color: '#b69cf0',
    face: [68, 8, 160],
    faceLosing: [172, 142, 160],
  },
  {
    id: 'angbao',
    name: 'Empty Ang Bao',
    line: 'Nothing inside. Not even $2.',
    color: '#9ed36a',
    face: [54, 10, 188],
  },
  {
    id: 'caishen',
    name: 'Broke Cai Shen',
    line: 'God of Fortune. Gave it all away on Friday.',
    color: '#7fdcc4',
    face: [50, 4, 200],
  },
  {
    id: 'goat',
    name: 'Money Goat',
    line: 'Ate the winnings. This is their year.',
    color: '#ff7f66',
    face: [52, 28, 200],
  },
  {
    id: 'auntie',
    name: 'Auntie Perm',
    line: 'Up $20 and still asking when you getting married.',
    color: '#ffe27a',
    face: [32, 18, 236],
  },
  {
    id: 'cracker',
    name: 'Nervous Firecracker',
    line: 'About to explode. Very sorry about it.',
    color: '#6fa0ff',
    face: [66, 66, 168],
  },
  {
    id: 'bakkwa',
    name: 'Handsome Bak Kwa',
    line: 'Queue three hours for this face.',
    color: '#e9a3f5',
    face: [42, 22, 216],
  },
  {
    id: 'uncle',
    name: 'Uncle One Fingernail',
    line: "Growing it since 1987. Don't ask what for.",
    color: '#ffb08a',
    face: [66, 6, 168],
  },
];

const BY_ID = new Map<string, Character>(CHARACTERS.map((c) => [c.id, c]));

/** Someone's character. Anyone still carrying a mascot from an older version gets a stand-in, always the same one. */
export function characterFor(mascot: string): Character {
  const known = BY_ID.get(mascot);
  if (known) return known;
  const sum = [...mascot].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return CHARACTERS[sum % CHARACTERS.length]!;
}

/** Someone nobody at the table has picked yet, so everyone starts out as somebody different. */
export function randomFreeCharacter(taken: string[]): CharacterId {
  const free = CHARACTERS.filter((c) => !taken.includes(c.id));
  const choices = free.length > 0 ? free : CHARACTERS;
  return choices[Math.floor(Math.random() * choices.length)]!.id;
}

export function moodFor(amount: Cents | undefined): Mood {
  if (!amount) return 'normal';
  return amount > 0 ? 'win' : 'lose';
}

// ---------------------------------------------------------------------------

const drawn = new Map<string, string>();

/** Each drawing is only made once. */
function drawing(id: CharacterId, pose: Pose): string {
  const key = `${id} ${pose}`;
  let svg = drawn.get(key);
  if (svg === undefined) {
    svg = `<g stroke="${INK}" stroke-width="6.5" stroke-linejoin="round" stroke-linecap="round" fill="none">${wobble(ART[id](pose))}</g>`;
    drawn.set(key, svg);
  }
  return svg;
}

function viewBox({ face, faceLosing }: Character, pose: Pose, faceOnly: boolean): string {
  if (!faceOnly) return '0 0 300 340';
  const [x, y, size] = (pose === 'lose' && faceLosing) || face;
  return `${x} ${y} ${size} ${size}`;
}

/** A character, head to toe, or only their face for small sizes. */
export function CharacterArt({
  mascot,
  pose = 'normal',
  faceOnly = false,
  className,
  style,
}: {
  mascot: string;
  pose?: Pose;
  faceOnly?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const character = characterFor(mascot);
  return (
    <svg
      viewBox={viewBox(character, pose, faceOnly)}
      role="img"
      aria-label={character.name}
      className={className}
      // Some lie down, wave or fall over the edge of their canvas.
      style={faceOnly ? style : { overflow: 'visible', ...style }}
      // Our own drawings, never anything a person typed.
      dangerouslySetInnerHTML={{ __html: drawing(character.id, pose) }}
    />
  );
}

/**
 * A character who moves: small habits all the time, and a jump or a splat whenever `moment` changes.
 * For the big ones. Smaller ones only react, see useReaction.
 */
export function LiveCharacter({
  mascot,
  pose = 'normal',
  moment = '',
  className = '',
}: {
  mascot: string;
  pose?: Pose;
  moment?: string;
  className?: string;
}) {
  const reaction = useReaction(moment, pose);
  // Everyone blinks at their own time.
  const offset = CHARACTERS.indexOf(characterFor(mascot)) * 0.7;
  return (
    <CharacterArt
      key={reaction.key}
      mascot={mascot}
      pose={pose}
      className={`alive alive-${pose} ${reaction.className} ${className}`}
      style={{ '--late': `-${offset}s` } as CSSProperties}
    />
  );
}

/**
 * Makes whatever gets this key and class name react once to each new moment. Nothing happens for the
 * moment that was already there when it came on the screen.
 */
export function useReaction(moment: string, pose: Pose): { key: string; className: string } {
  const [first] = useState(moment);
  return { key: moment, className: moment === first ? '' : `reacts reacts-${pose}` };
}

/** Room around a picture for whatever sticks out, and where the ground is, from 0 to 1. */
const FRAME = { x: -40, y: -30, width: 380, height: 370 };
export const GROUND = (333 - FRAME.y) / FRAME.height;

/** The same as a picture, for drawing on a canvas. */
export async function characterImage(
  mascot: string,
  { pose = 'normal', faceOnly = false, width }: { pose?: Pose; faceOnly?: boolean; width: number },
): Promise<HTMLImageElement> {
  const character = characterFor(mascot);
  const box = faceOnly ? viewBox(character, pose, true) : `${FRAME.x} ${FRAME.y} ${FRAME.width} ${FRAME.height}`;
  const height = faceOnly ? width : (width * FRAME.height) / FRAME.width;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${box}">${drawing(character.id, pose)}</svg>`,
  )}`;
  await image.decode();
  return image;
}
