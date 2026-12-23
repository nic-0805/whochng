import { useCallback, useState } from 'react';
import { formatCents, formatMobile, payNowPayload, type Player, type Transfer } from '@whochng/core';
import { QrCode } from './QrCode';
import { payNowImage, shareImage } from './lib/images';
import { useImage } from './lib/useImage';
import { Button, TextButton, cx, inputLook } from './ui';

/** One payment as a PayNow QR. Shown to the payer, or by the receiver for the payer to scan. */
export function PayNowQr({
  payment,
  to,
  mobile,
  /** True on the receiver's own phone: they hold it out, so there's nothing to save. */
  showing,
  onToast,
}: {
  payment: Transfer;
  to: Player;
  mobile: string;
  showing: boolean;
  onToast: (message: string) => void;
}) {
  const { amount } = payment;
  const payload = payNowPayload(mobile, amount);
  const image = useImage(useCallback(() => payNowImage(payload, to.name, amount), [payload, to.name, amount]));

  const save = async () => {
    if (!image) return;
    const outcome = await shareImage(image.blob, `paynow-${to.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.png`);
    if (outcome === 'saved') onToast('QR saved. Open it from your bank app.');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(mobile);
      onToast('Number copied');
    } catch {
      onToast("Couldn't copy on this browser");
    }
  };

  return (
    <div className="grid grid-cols-1 justify-items-center gap-3">
      <p className="outlined font-display text-5xl leading-none text-sun" data-text={formatCents(amount)}>
        {formatCents(amount)}
      </p>
      <QrCode
        text={payload}
        label={`PayNow QR to pay ${to.name} ${formatCents(amount)}`}
        className="inked blob w-full max-w-60"
      />
      <p className="text-center text-sm text-ink-soft">
        Scan with any bank app that has PayNow. Check the name it shows before you pay.
      </p>
      {!showing && (
        <>
          <Button block disabled={!image} onClick={save}>
            Save QR image
          </Button>
          <p className="text-center text-sm text-ink-soft">
            Paying with this phone? Save the QR, then open it from your bank app's scanner. Or pay{' '}
            <TextButton onClick={copy}>{formatMobile(mobile)}</TextButton> yourself.
          </p>
        </>
      )}
    </div>
  );
}

const REMEMBERED_KEY = 'whochng:my-paynow:v1';

function remembered(): string {
  try {
    return localStorage.getItem(REMEMBERED_KEY) ?? '';
  } catch {
    return '';
  }
}

function remember(mobile: string | null): void {
  try {
    if (mobile === null) localStorage.removeItem(REMEMBERED_KEY);
    else localStorage.setItem(REMEMBERED_KEY, mobile);
  } catch {
    // Private mode. They'll type it again next time.
  }
}

/** Add or change a PayNow number. */
export function PayNowForm({
  current,
  mine,
  onSave,
  onDone,
}: {
  current: string | undefined;
  /** Your own phone: offer the number you used last time. It's never sent until you press Save. */
  mine: boolean;
  onSave: (mobile: string | null) => Promise<string | null>;
  /** Called with the saved text, or null after removing the number. */
  onDone: (mobile: string | null) => void;
}) {
  const [text, setText] = useState(current ?? (mine ? remembered() : ''));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (mobile: string | null) => {
    setBusy(true);
    const problem = await onSave(mobile);
    setBusy(false);
    setError(problem);
    if (problem) return;
    if (mine) remember(mobile);
    onDone(mobile);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit(text);
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label="PayNow mobile number"
          type="tel"
          inputMode="tel"
          autoComplete={mine ? 'tel-national' : 'off'}
          placeholder="9123 4567"
          value={text}
          maxLength={20}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
          }}
          className={cx(inputLook, 'min-h-13 flex-1 text-lg font-bold')}
        />
        <Button type="submit" disabled={busy || text.trim() === ''}>
          Save
        </Button>
      </div>
      {error && (
        <p className="mt-2 font-bold text-lose-deep" role="alert">
          {error}
        </p>
      )}
      {current && (
        <Button variant="quiet" small block className="mt-2" disabled={busy} onClick={() => submit(null)}>
          Remove this number
        </Button>
      )}
    </form>
  );
}
