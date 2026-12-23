import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHARACTERS, characterFor, randomFreeCharacter } from '../src/characters';
import { ART } from '../src/characters/art';
import { TROPHIES } from '../src/characters/trophies';
import { wobble } from '../src/characters/wobble';

describe('characters', () => {
  it('there is one for every seat at the table, each with their own colour', () => {
    expect(CHARACTERS.map((c) => c.id).sort()).toEqual(Object.keys(ART).sort());
    expect(new Set(CHARACTERS.map((c) => c.color)).size).toBe(12);
  });

  it('pull a different face for winning and losing', () => {
    for (const { id } of CHARACTERS) {
      const poses = (['normal', 'win', 'lose'] as const).map((pose) => ART[id](pose));
      expect(new Set(poses).size, id).toBe(3);
    }
  });

  it('are drawn without a slip of the pen', () => {
    for (const { id } of CHARACTERS) {
      for (const pose of ['normal', 'win', 'lose', 'long'] as const) {
        const svg = wobble(ART[id](pose));
        expect(svg, `${id} ${pose}`).not.toMatch(/NaN|undefined|null|Infinity|false|\[object/);
        expect(svg.match(/<g/g)?.length ?? 0, `${id} ${pose}`).toBe(svg.match(/<\/g>/g)?.length ?? 0);
      }
    }
  });

  it('always have something that moves, with a movement that exists', () => {
    const css = readFileSync(new URL('../src/characters/motion.css', import.meta.url), 'utf8');
    for (const { id } of CHARACTERS) {
      for (const pose of ['normal', 'win', 'lose'] as const) {
        const habits = [...ART[id](pose).matchAll(/class="(does-\w+)"/g)].map((m) => m[1]!);
        expect(habits.filter((habit) => habit !== 'does-blink').length, `${id} ${pose}`).toBeGreaterThan(0);
        for (const habit of habits) expect(css).toContain(`.${habit} {`);
      }
    }
  });

  it('new people get someone who is still free', () => {
    const taken = CHARACTERS.slice(1).map((c) => c.id);
    expect(randomFreeCharacter(taken)).toBe('cat');
    expect(CHARACTERS.map((c) => c.id)).toContain(randomFreeCharacter(CHARACTERS.map((c) => c.id)));
  });

  it('a mascot from an older version always gets the same stand-in', () => {
    expect(characterFor('kitty')).toBe(characterFor('kitty'));
    expect(characterFor('koi').name).toBe('Legs Koi');
  });
});

describe('trophies', () => {
  const trophies = Object.entries(TROPHIES);

  it('are all different, and drawn without a slip of the pen', () => {
    expect(new Set(trophies.map(([, { draw }]) => draw())).size).toBe(18);
    for (const [award, { draw }] of trophies) {
      const svg = wobble(draw());
      expect(svg, award).not.toMatch(/NaN|undefined|null|Infinity|false|\[object/);
      expect(svg.match(/<g/g)?.length ?? 0, award).toBe(svg.match(/<\/g>/g)?.length ?? 0);
    }
  });
});

describe('wobble', () => {
  it('moves lines a little, and only a little', () => {
    const numbers = (svg: string) => (svg.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    const [x, y] = numbers(wobble('<path d="M100 50 L200 50"/>').split('Q')[0]!);
    expect(Math.abs(x! - 100)).toBeLessThanOrEqual(3);
    expect(Math.abs(y! - 50)).toBeLessThanOrEqual(3);
    expect([x, y]).not.toEqual([100, 50]);
  });

  it('keeps lines that met together', () => {
    const start = (d: string) => /M ([-\d.]+ [-\d.]+)/.exec(wobble(`<path d="${d}"/>`))![1];
    const end = (d: string) => /([-\d.]+ [-\d.]+)"/.exec(wobble(`<path d="${d}"/>`))![1];
    expect(end('M0 0 L80 90')).toBe(start('M80 90 L10 10'));
    expect(end('M0 0 q20 60 80 90')).toBe(start('M80 90 L10 10'));
  });

  it('draws the same thing every time', () => {
    expect(wobble(ART.goat('win'))).toBe(wobble(ART.goat('win')));
  });
});
