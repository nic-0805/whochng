/** From a drawing in draw.ts to something you can put on the screen or in a picture. */
import { INK } from './draw';
import { wobble } from './wobble';

const drawn = new Map<string, string>();

/** The finished drawing, in ink and by hand. Each one is only made once. */
export function inked(key: string, draw: () => string): string {
  let svg = drawn.get(key);
  if (svg === undefined) {
    svg = `<g stroke="${INK}" stroke-width="6.5" stroke-linejoin="round" stroke-linecap="round" fill="none">${wobble(draw())}</g>`;
    drawn.set(key, svg);
  }
  return svg;
}

/** A drawing as a picture, for on a canvas. */
export async function toImage(svg: string, viewBox: string, width: number, height: number): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${svg}</svg>`,
  )}`;
  await image.decode();
  return image;
}
