/** Brushes for drawing characters. Each returns a piece of SVG. The canvas is 300 x 340, feet at about y=325. */

export const INK = '#241611';
export const SKIN = '#f2b98c';
export const WHITE = '#fffdf4';
/** The inside of a mouth. */
export const MOUTH = '#7d1626';

/** A shape or line with an ink outline. `more` is for extra attributes. */
export function p(d: string, fill = 'none', width?: number, more = ''): string {
  return `<path d="${d}" fill="${fill}"${width === undefined ? '' : ` stroke-width="${width}"`} ${more}/>`;
}

/** Move, turn and scale a drawing. */
export function at(x: number, y: number, inner: string, { turn = 0, scale = 1 } = {}): string {
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale})">${inner}</g>`;
}

/** What a part can do by itself. The movements are in motion.css. */
export type Habit =
  | 'waving' // never stops
  | 'wave'
  | 'wag'
  | 'bob'
  | 'pump'
  | 'chew'
  | 'gulp'
  | 'twitch'
  | 'jiggle'
  | 'shake'
  | 'burst'
  | 'smoke'
  | 'float'
  | 'drip'
  | 'twinkle'
  | 'flutter'
  | 'flap';

/**
 * A part with a habit, for characters big enough to see it. `x` and `y` are the point it turns around,
 * `by` is how far in degrees, and `late` keeps two of the same from moving in step.
 */
export function move(habit: Habit, x: number, y: number, inner: string, { by = 0, late = 0 } = {}): string {
  const style = `transform-origin:${x}px ${y}px${by ? `;--by:${by}deg` : ''}${late ? `;animation-delay:-${late}s` : ''}`;
  return `<g class="does-${habit}" style="${style}">${inner}</g>`;
}

/** Somewhere in the first three seconds, always the same for the same place. */
const lateness = (x: number, y: number) => (Math.abs(x * 7 + y * 13) % 30) / 10;

/** A shut eyelid, only seen for a moment now and then. */
export function blink(x: number, y: number, rx: number, ry: number, skin: string): string {
  const lid = `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${skin}"/>`;
  const lash = p(`M${x - rx} ${y + 2} q${rx} ${ry * 0.6} ${2 * rx} 0`, 'none', 5);
  return `<g class="does-blink" opacity="0">${lid}${lash}</g>`;
}

/** An eye. dx and dy are where it looks; `lid` is how far it's closed, from -1 (wide open) to 1 (shut). */
export function eye(x: number, y: number, r: number, dx: number, dy: number, lid = -1, skin = SKIN): string {
  const ry = r * 1.15;
  const eyeball =
    `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${ry}" fill="${WHITE}"/>` +
    `<circle cx="${x + dx}" cy="${y + dy}" r="${r * 0.34}" fill="${INK}" stroke="none"/>`;
  const shut = blink(x, y, r, ry, skin);
  if (lid <= -1) return eyeball + shut;
  // The lid follows the eyeball from one side, over the top, to the other.
  const from = Math.PI - Math.asin(lid);
  const to = 2 * Math.PI + Math.asin(lid);
  const edge = Array.from({ length: 13 }, (_, i) => {
    const angle = from + ((to - from) * i) / 12;
    return `${(x + r * Math.cos(angle)).toFixed(1)} ${(y + ry * Math.sin(angle)).toFixed(1)}`;
  });
  return eyeball + p(`M${edge.join(' L')}z`, skin, 5) + shut;
}

/** An arm, a leg, a hoop: a thick line with an outline. */
export function tube(d: string, color: string, width: number): string {
  return p(d, 'none', width + 11) + p(d, 'none', width, `stroke="${color}"`);
}

export function leg(x: number, bend: number, skin: string, width = 8, top = 262): string {
  return tube(`M${x} ${top} q${bend} ${(318 - top) / 2} 0 ${318 - top}`, skin, width);
}

/** 1 points right, -1 points left. */
type Direction = 1 | -1;

const facing = (x: number, dir: Direction, inner: string) =>
  `<g transform="translate(${x} 0) scale(${dir} 1)">${inner}</g>`;

export function slipper(x: number, dir: Direction, color: string): string {
  const sole = p('M-9 318 q-2 -12 10 -12 q26 -2 34 10 q2 10 -8 10 l-30 0 q-8 0 -6 -8z', color);
  return facing(x, dir, sole + p('M8 307 q8 6 8 18', 'none', 4));
}

export function bareFoot(x: number, dir: Direction, skin = SKIN): string {
  const foot = p('M-9 326 q-3 -20 10 -20 q16 0 34 9 q8 5 2 11z', skin);
  return facing(x, dir, foot + p('M22 315 l2 8 M30 318 l1 6', 'none', 3));
}

/** Leg hair, belly hair. Each one: where, and which way it sticks out. */
export function hairs(list: [x: number, y: number, dir: number][]): string {
  return p(list.map(([x, y, dir]) => `M${x} ${y} l${dir * 8} 4`).join(' '), 'none', 2.6);
}

export function tooth(x: number, y: number, width = 13, height = 14): string {
  return p(`M${x} ${y} l1 ${height} l${width - 2} 1 l1 -${height}z`, WHITE, 3.5);
}

export function drop(x: number, y: number, scale = 1): string {
  const water = p('M0 0 q-11 17 0 21 q12 -3 0 -21z', '#d5f3ff', 3.5);
  return at(x, y, move('drip', 0, 0, water, { late: lateness(x, y) }), { scale });
}

export function spark(x: number, y: number, scale = 1): string {
  const star = p('M0 -15 q3 12 15 15 q-12 3 -15 15 q-3 -12 -15 -15 q12 -3 15 -15z', WHITE, 3.5);
  return at(x, y, move('twinkle', 0, 0, star, { late: lateness(x, y) }), { scale });
}

/** A banknote. */
export function note(x: number, y: number, turn: number, scale = 1): string {
  const paper = p('M-24 -13 L24 -14 L25 13 L-24 14z', '#8fd694', 4.5);
  return at(x, y, `${paper}<circle r="6.5" fill="${WHITE}" stroke-width="3.5"/>`, { turn, scale });
}

/** What flies out of an empty wallet. */
export function moth(x: number, y: number, scale = 1): string {
  const wings = p(
    'M0 0 q-24 -26 -28 -4 q0 14 26 10 q-15 16 -3 18 q12 0 9 -20 q25 6 24 -8 q-4 -16 -28 4z',
    '#d9c9b0',
    4,
  );
  const feelers = p('M0 2 l-5 -14 M2 2 l6 -13', 'none', 3);
  return at(x, y, move('flutter', 0, 0, move('flap', 0, 0, wings + feelers), { late: lateness(x, y) }), { scale });
}

export function mirror(inner: string): string {
  return `<g transform="translate(300 0) scale(-1 1)">${inner}</g>`;
}
