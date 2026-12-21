/**
 * Money is always stored as an integer number of cents.
 * Floating-point dollars (0.1 + 0.2 !== 0.3) are exactly the kind of
 * "the tally doesn't add up" bug this app exists to prevent.
 */
export type Cents = number;

export function isCents(value: unknown): value is Cents {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

const DOLLARS_PATTERN = /^\$?(\d{1,7})(?:\.(\d{1,2}))?$/;

/**
 * Parse what a person types into a bet box ("5", "$2.50", "0.5") into cents.
 * Returns null for anything that isn't a non-negative amount with at most 2 decimals.
 */
export function parseDollars(input: string): Cents | null {
  const match = DOLLARS_PATTERN.exec(input.trim());
  if (!match) return null;
  const dollars = Number(match[1]);
  const fraction = (match[2] ?? '').padEnd(2, '0');
  return dollars * 100 + Number(fraction);
}

export interface FormatOptions {
  /** Prefix positive amounts with "+" (for win/loss displays). */
  signed?: boolean;
}

/** 550 → "$5.50", 500 → "$5", -200 → "-$2", with signed: 1000 → "+$10". */
export function formatCents(cents: Cents, options: FormatOptions = {}): string {
  if (!isCents(cents)) throw new TypeError(`Not an integer cents amount: ${cents}`);
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100);
  const rest = abs % 100;
  const body = rest === 0 ? `$${dollars}` : `$${dollars}.${String(rest).padStart(2, '0')}`;
  if (cents < 0) return `-${body}`;
  if (cents > 0 && options.signed) return `+${body}`;
  return body;
}
