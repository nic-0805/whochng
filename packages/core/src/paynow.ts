/**
 * PayNow QR codes, made entirely on the phone. No bank or payment service is involved:
 * the code just tells the payer's bank app who to pay and how much.
 *
 * The format is a list of fields, each written as a 2-digit id, a 2-digit length and the
 * value (EMVCo's QR standard, with Singapore's SGQR rules on top). Field 26 holds the PayNow
 * details as a list of its own, and field 63 is a checksum of everything before it.
 */
import type { PlayerId, Transfer } from './ledger.js';
import type { Cents } from './money.js';

/** Everyone's PayNow number: 8 digits, no country code. */
export type PayNowNumbers = Readonly<Record<PlayerId, string>>;

/** "+65 9123 4567" → "91234567", or null if it isn't a Singapore mobile number. */
export function normalizeMobile(text: string): string | null {
  const digits = text.replace(/[\s()-]/g, '').replace(/^(\+65|65(?=\d{8}$))/, '');
  return /^[89]\d{7}$/.test(digits) ? digits : null;
}

export function formatMobile(mobile: string): string {
  return `${mobile.slice(0, 4)} ${mobile.slice(4)}`;
}

/** The text inside a PayNow QR for an exact amount. */
export function payNowPayload(mobile: string, amount: Cents): string {
  if (normalizeMobile(mobile) !== mobile) throw new RangeError('Not a Singapore mobile number');
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError('Amount must be a positive number of cents');

  const payNow = [
    field('00', 'SG.PAYNOW'),
    field('01', '0'), // the next field is a mobile number (2 would mean a company's UEN)
    field('02', `+65${mobile}`),
    field('03', '0'), // the payer can't change the amount
  ].join('');
  return withChecksum(
    [
      field('00', '01'), // format version
      field('01', '12'), // made for one payment, not a printed shop code
      field('26', payNow),
      field('52', '0000'), // not a business
      field('53', '702'), // Singapore dollars
      field('54', `${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, '0')}`),
      field('58', 'SG'),
      field('59', 'NA'), // bank apps show the name registered with PayNow instead
      field('60', 'Singapore'),
    ].join(''),
  );
}

export function field(id: string, value: string): string {
  return id + String(value.length).padStart(2, '0') + value;
}

/** The checksum also covers its own id and length ("6304"). */
export function withChecksum(fields: string): string {
  const text = `${fields}6304`;
  return text + crc16(text).toString(16).toUpperCase().padStart(4, '0');
}

/** CRC-16/CCITT-FALSE, the variant EMVCo asks for. The payload is plain ASCII. */
export function crc16(text: string): number {
  let crc = 0xffff;
  for (let i = 0; i < text.length; i++) {
    crc ^= text.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc;
}

/**
 * The PayNow numbers one person may see: their own, and those of people they owe right now.
 * Phone numbers are personal, and anyone with the room code can walk in.
 */
export function visiblePayNow(numbers: PayNowNumbers, payments: readonly Transfer[], viewer: PlayerId): PayNowNumbers {
  const allowed = new Set([viewer, ...payments.filter((p) => p.from === viewer).map((p) => p.to)]);
  return Object.fromEntries(Object.entries(numbers).filter(([id]) => allowed.has(id)));
}
