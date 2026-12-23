import jsQR from 'jsqr';
import { PNG } from 'pngjs';

/** What a bank app would read from a PayNow QR code. */
export interface PayNowCode {
  mobile: string | undefined;
  amount: string | undefined;
  /** Everything in the code, to check that two images hold the same one. */
  text: string;
}

/** Scan a PayNow QR in a picture, like a bank app does. Throws if there's nothing to scan. */
export function scanPayNow(image: Buffer): PayNowCode {
  const { data, width, height } = PNG.sync.read(image);
  const text = jsQR(new Uint8ClampedArray(data), width, height)?.data;
  if (!text) throw new Error('No QR code could be read from the picture');
  const fields = readFields(text);
  return { mobile: readFields(fields.get('26') ?? '').get('02'), amount: fields.get('54'), text };
}

/** SGQR is a list of fields: a two-digit id, a two-digit length, then the value. */
function readFields(text: string): Map<string, string> {
  const fields = new Map<string, string>();
  for (let at = 0; at < text.length;) {
    const start = at + 4;
    const end = start + Number(text.slice(at + 2, start));
    fields.set(text.slice(at, at + 2), text.slice(start, end));
    at = end;
  }
  return fields;
}
