import { describe, expect, it } from 'vitest';
import { formatCents, parseDollars } from '../src/index.js';

describe('parseDollars', () => {
  it.each([
    ['5', 500],
    ['$5', 500],
    ['5.5', 550],
    ['5.50', 550],
    ['0.05', 5],
    [' 12 ', 1200],
    ['0', 0],
  ])('parses %j as %i cents', (input, cents) => {
    expect(parseDollars(input)).toBe(cents);
  });

  it.each(['', 'abc', '-5', '5.555', '5.', '.5', '1e3', '$', '5,00'])('rejects %j', (input) => {
    expect(parseDollars(input)).toBeNull();
  });
});

describe('formatCents', () => {
  it('drops .00 and keeps real cents', () => {
    expect(formatCents(500)).toBe('$5');
    expect(formatCents(550)).toBe('$5.50');
    expect(formatCents(5)).toBe('$0.05');
    expect(formatCents(0)).toBe('$0');
  });

  it('shows signs', () => {
    expect(formatCents(-200)).toBe('-$2');
    expect(formatCents(1000, { signed: true })).toBe('+$10');
    expect(formatCents(0, { signed: true })).toBe('$0');
  });

  it('refuses non-integer amounts', () => {
    expect(() => formatCents(1.5)).toThrow(TypeError);
  });
});
