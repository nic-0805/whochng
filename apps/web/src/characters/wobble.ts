/**
 * Makes clean vector lines look drawn by a slightly nervous hand.
 *
 * An SVG filter could do this too, but filters are blurry on some phones and slow to animate.
 * Moving the points themselves costs nothing once the drawing is made.
 */

type Point = [x: number, y: number];

/** One stretch of line between two corners. */
type Segment = (t: number) => Point;

/** How far lines stray, and how far apart the bumps are. */
const STRAY = 2.7;
const BUMP = 19;
/** Distance between the points a line is redrawn from. */
const STEP = 8;

/** Redraw every shape in a piece of SVG by hand. */
export function wobble(svg: string): string {
  return svg
    .replace(/<ellipse cx="([^"]+)" cy="([^"]+)" rx="([^"]+)" ry="([^"]+)"/g, (_, x, y, rx, ry) => {
      return `<path d="${wobblePath(ovalPath(+x, +y, +rx, +ry))}"`;
    })
    .replace(/<path d="([^"]+)"/g, (_, d: string) => `<path d="${wobblePath(d)}"`);
}

function ovalPath(x: number, y: number, rx: number, ry: number): string {
  // The usual trick for a quarter circle out of one Bézier curve.
  const [kx, ky] = [rx * 0.5523, ry * 0.5523];
  return (
    `M${x - rx} ${y} C${x - rx} ${y - ky} ${x - kx} ${y - ry} ${x} ${y - ry} ` +
    `C${x + kx} ${y - ry} ${x + rx} ${y - ky} ${x + rx} ${y} ` +
    `C${x + rx} ${y + ky} ${x + kx} ${y + ry} ${x} ${y + ry} ` +
    `C${x - kx} ${y + ry} ${x - rx} ${y + ky} ${x - rx} ${y}z`
  );
}

function wobblePath(d: string): string {
  // Already redrawn: ovals come through here a second time.
  if (d.startsWith('M ')) return d;
  let out = '';
  let at: Point = [0, 0];
  let start: Point = at;
  const draw = (segment: Segment, length: number, end: Point) => {
    const count = Math.max(1, Math.round(length / STEP));
    const points = Array.from({ length: count + 1 }, (_, i) => stray(segment(i / count)));
    // Curving through the halfway points keeps the line smooth, and both ends exactly where they were.
    for (let i = 1; i < count; i++) {
      const [p, next] = [points[i]!, points[i + 1]!];
      const to: Point = i === count - 1 ? next : [(p[0] + next[0]) / 2, (p[1] + next[1]) / 2];
      out += `Q${show(p)} ${show(to)}`;
    }
    if (count === 1) out += `L${show(points[1]!)}`;
    at = end;
  };

  for (const [, command, rest] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/gi)) {
    const relative = command === command!.toLowerCase();
    const numbers = (rest!.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? []).map(Number);
    const kind = command!.toUpperCase();
    if (kind === 'Z') {
      const [from, to] = [at, start];
      if (distance(from, to) > 0.5) draw((t) => mix(from, to, t), distance(from, to), to);
      out += 'Z';
      at = start;
      continue;
    }
    const size = kind === 'C' ? 6 : kind === 'Q' ? 4 : 2;
    for (let i = 0; i + size <= numbers.length; i += size) {
      const from = at;
      const points: Point[] = [];
      for (let j = i; j < i + size; j += 2) {
        const [x, y] = [numbers[j]!, numbers[j + 1]!];
        points.push(relative ? [from[0] + x, from[1] + y] : [x, y]);
      }
      const end = points.at(-1)!;
      if (kind === 'M' && i === 0) {
        out += `M ${show(stray(end))}`;
        at = start = end;
        continue;
      }
      const corners = [from, ...points];
      const length = corners.slice(1).reduce((sum, p, k) => sum + distance(corners[k]!, p), 0);
      draw((t) => along(corners, t), length, end);
    }
  }
  return out;
}

/** A point on a straight line or Bézier curve: keep mixing neighbours until one is left. */
function along(points: Point[], t: number): Point {
  if (points.length === 1) return points[0]!;
  return along(
    points.slice(1).map((p, i) => mix(points[i]!, p, t)),
    t,
  );
}

function mix(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** The same place always strays the same way, so lines that met before still meet. */
function stray([x, y]: Point): Point {
  return [x + STRAY * noise(x, y, 1), y + STRAY * noise(x, y, 2)];
}

/** Smooth random hills between -1 and 1. */
function noise(x: number, y: number, seed: number): number {
  const [cx, cy] = [Math.floor(x / BUMP), Math.floor(y / BUMP)];
  const [tx, ty] = [ease(x / BUMP - cx), ease(y / BUMP - cy)];
  const top = lerp(random(cx, cy, seed), random(cx + 1, cy, seed), tx);
  const bottom = lerp(random(cx, cy + 1, seed), random(cx + 1, cy + 1, seed), tx);
  return lerp(top, bottom, ty);
}

function random(x: number, y: number, seed: number): number {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(seed, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  return ((n ^ (n >>> 16)) & 0xffff) / 0x7fff - 1;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const show = ([x, y]: Point) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;
