import { describe, expect, it } from 'vitest';
import { balancesFromTransfers, settle } from '../src/index.js';

const balances = (entries: Record<string, number>) => new Map(Object.entries(entries));

describe('settle', () => {
  it('returns nothing when everyone is even', () => {
    expect(settle(balances({ a: 0, b: 0 }))).toEqual([]);
  });

  it('biggest loser pays biggest winner first', () => {
    expect(settle(balances({ wei: 3000, jiahui: 500, marcus: -2500, priya: -1000 }))).toEqual([
      { from: 'marcus', to: 'wei', amount: 2500 },
      { from: 'priya', to: 'jiahui', amount: 500 },
      { from: 'priya', to: 'wei', amount: 500 },
    ]);
  });

  it('the payments move exactly what each person is up or down', () => {
    const start = balances({ a: 1234, b: -567, c: -667, d: 0 });
    const moved = balancesFromTransfers(settle(start));
    for (const [id, balance] of start) {
      expect(moved.get(id) ?? 0).toBe(balance);
    }
  });

  it('refuses balances that do not sum to zero', () => {
    expect(() => settle(balances({ a: 100, b: -99 }))).toThrow(RangeError);
  });
});
