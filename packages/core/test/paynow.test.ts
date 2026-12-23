import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  crc16,
  field,
  formatMobile,
  normalizeMobile,
  payNowPayload,
  visiblePayNow,
  withChecksum,
} from '../src/paynow.js';

/** Read a payload back into its fields, the way a bank app does. */
function read(text: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (let i = 0; i < text.length;) {
    const length = Number(text.slice(i + 2, i + 4));
    fields[text.slice(i, i + 2)] = text.slice(i + 4, i + 4 + length);
    i += 4 + length;
  }
  return fields;
}

const mobiles = fc.integer({ min: 80_000_000, max: 99_999_999 }).map(String);

describe('mobile numbers', () => {
  it('accepts the ways people write them', () => {
    for (const text of ['91234567', '9123 4567', '+65 9123 4567', '+6591234567', '6591234567', '9123-4567']) {
      expect(normalizeMobile(text), text).toBe('91234567');
    }
    expect(normalizeMobile('8123 4567')).toBe('81234567');
    expect(formatMobile('91234567')).toBe('9123 4567');
  });

  it('refuses landlines, foreign numbers and typos', () => {
    for (const text of ['', '61234567', '9123456', '912345678', '+60 12 345 6789', 'S1234567A', '9123456a']) {
      expect(normalizeMobile(text), text).toBeNull();
    }
  });
});

describe('PayNow payload', () => {
  it('uses the standard checksum', () => {
    // The published check value for CRC-16/CCITT-FALSE.
    expect(crc16('123456789')).toBe(0x29b1);
  });

  it('matches a published example', () => {
    // Inputs and checksum from the README of https://github.com/VirgilZhao/paynow
    const payNow = [
      field('00', 'SG.PAYNOW'),
      field('01', '2'),
      field('02', '12345678'),
      field('03', '0'),
      field('04', '20260304'),
    ].join('');
    const payload = withChecksum(
      [
        field('00', '01'),
        field('01', '12'),
        field('26', payNow),
        field('52', '0000'),
        field('53', '702'),
        field('54', '0.99'),
        field('58', 'SG'),
        field('59', 'testcompany'),
        field('60', 'Singapore'),
        field('62', field('01', 'testordernumber12345678')),
      ].join(''),
    );
    expect(payload.slice(-4)).toBe('0047');
  });

  it('says who to pay and exactly how much', () => {
    const fields = read(payNowPayload('91234567', 1250));
    expect(read(fields['26']!)).toEqual({ '00': 'SG.PAYNOW', '01': '0', '02': '+6591234567', '03': '0' });
    expect(fields).toMatchObject({ '00': '01', '01': '12', '53': '702', '54': '12.50', '58': 'SG' });
  });

  it('writes any amount to the exact cent, with a checksum that holds', () => {
    fc.assert(
      fc.property(mobiles, fc.integer({ min: 1, max: 10_000_000 }), (mobile, amount) => {
        const payload = payNowPayload(mobile, amount);
        const fields = read(payload);
        expect(fields['54']).toMatch(/^\d+\.\d\d$/);
        expect(Number(fields['54']!.replace('.', ''))).toBe(amount);
        expect(parseInt(fields['63']!, 16)).toBe(crc16(payload.slice(0, -4)));
      }),
    );
  });

  it('refuses amounts and numbers that make no sense', () => {
    expect(() => payNowPayload('91234567', 0)).toThrow(RangeError);
    expect(() => payNowPayload('91234567', 1.5)).toThrow(RangeError);
    expect(() => payNowPayload('61234567', 100)).toThrow(RangeError);
  });
});

describe('who sees which number', () => {
  const numbers = { wei: '91111111', jiaHui: '92222222', marcus: '93333333' };
  const payments = [{ from: 'wei', to: 'jiaHui', amount: 1000 }];

  it('only yours, and those of people you owe', () => {
    expect(visiblePayNow(numbers, payments, 'wei')).toEqual({ wei: '91111111', jiaHui: '92222222' });
    expect(visiblePayNow(numbers, payments, 'jiaHui')).toEqual({ jiaHui: '92222222' });
    expect(visiblePayNow(numbers, payments, 'stranger')).toEqual({});
  });
});
