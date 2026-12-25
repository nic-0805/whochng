import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { formatCents, type Cents } from '@whochng/core';
import { CharacterArt, characterFor, type Mood } from './characters';

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------

const AVATAR_SIZES = { sm: 'size-10', md: 'size-13', lg: 'size-16' } as const;

/** Someone's face in a circle of their colour. The banker's has square shoulders and a red frame. */
export function Avatar({
  mascot,
  mood = 'normal',
  size = 'md',
  banker = false,
}: {
  mascot: string;
  mood?: Mood;
  size?: keyof typeof AVATAR_SIZES;
  banker?: boolean;
}) {
  return (
    <span
      className={cx(
        'block shrink-0 overflow-hidden border-3 border-ink',
        banker ? 'blob-sm shadow-[0_0_0_3.5px_#e8432e]' : 'rounded-full',
        AVATAR_SIZES[size],
      )}
      style={{ backgroundColor: characterFor(mascot).color }}
    >
      <CharacterArt mascot={mascot} pose={mood} faceOnly className="size-full" />
    </span>
  );
}

// ---------------------------------------------------------------------------

export function Money({
  cents,
  signed = false,
  plain = false,
  className,
}: {
  cents: Cents;
  signed?: boolean;
  /** No green or red, for on top of a colour. */
  plain?: boolean;
  className?: string;
}) {
  const tone = !signed || plain || cents === 0 ? '' : cents > 0 ? 'text-win-deep' : 'text-lose-deep';
  return <span className={cx('tabular font-display', tone, className)}>{formatCents(cents, { signed })}</span>;
}

/** The number everyone is here for, as big as fits across the nearest @container. */
export function BigTotal({ cents, max }: { cents: Cents; /** The size of a short total, in rem. */ max: number }) {
  const text = formatCents(cents, { signed: true });
  // With its outline, a letter is about two thirds as wide as it is tall.
  const width = text.length * 0.66;
  const [first] = useState(text);
  return (
    <span
      key={text}
      data-text={text}
      className={cx(
        'outlined font-display leading-none whitespace-nowrap',
        text !== first && 'animate-bump',
        cents === 0 ? 'text-cream' : cents > 0 ? 'text-win' : 'text-lose',
      )}
      style={{ fontSize: `min(${max}rem, 14dvh, ${100 / width}cqw)` }}
    >
      {text}
    </span>
  );
}

// ---------------------------------------------------------------------------

/** A button that can't be pressed yet is only an outline. */
const OFF = 'disabled:border-ink/35 disabled:bg-paper/35 disabled:text-ink/45 disabled:shadow-none';

const BUTTON_VARIANTS = {
  primary: `inked blob chunky bg-sun ${OFF}`,
  secondary: `inked blob chunky bg-cream ${OFF}`,
  danger: `inked blob chunky bg-lose ${OFF}`,
  /** Only words, for things you rarely need. */
  quiet: 'underline decoration-2 underline-offset-4 disabled:opacity-45',
} as const;

export function Button({
  variant = 'primary',
  small = false,
  block = false,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTON_VARIANTS;
  small?: boolean;
  block?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-2 text-center leading-tight',
        variant === 'quiet' ? 'font-bold' : 'font-display',
        small ? 'min-h-10 px-4 text-base' : 'min-h-13 px-5 text-xl',
        BUTTON_VARIANTS[variant],
        block && 'w-full',
        className,
      )}
    />
  );
}

/** Underlined words you can tap, inside or next to a sentence. */
export function TextButton({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cx('min-h-8 font-bold underline decoration-2 underline-offset-3', className)}
    />
  );
}

/** A small paper label. */
export function Tag({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span className={cx('inline-block rounded-lg border-2 border-ink bg-cream px-1.5 text-sm font-bold', className)}>
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------

/** A panel that slides up from the bottom, like a native phone sheet. */
export function Sheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button aria-label="Close" className="animate-fade-in absolute inset-0 bg-ink/60" onClick={onClose} />
      <div className="animate-sheet-up safe-bottom relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[2rem] border-x-4 border-t-4 border-ink bg-cream px-5 pt-3">
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-ink" />
        <h2 id={titleId} className="mb-4 font-display text-3xl leading-none">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmSheet({
  open,
  title,
  body,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="mb-5 text-ink-soft">{body}</div>
      <div className="grid grid-cols-2 gap-3 pb-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------------------

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2.5">
      <span className="flex-1">
        <span className="block font-bold">{label}</span>
        {hint && <span className="block text-sm text-ink-soft">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className={cx(
          'relative h-8 w-14 shrink-0 rounded-full border-3 border-ink transition',
          'peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ink',
          checked ? 'bg-win' : 'bg-line',
        )}
      >
        <span
          className={cx(
            'absolute -top-0.5 -left-0.5 size-7.5 rounded-full border-3 border-ink bg-paper transition',
            checked && 'translate-x-6',
          )}
        />
      </span>
    </label>
  );
}

export function Stepper({
  value,
  onChange,
  min,
  max,
  format = String,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  format?: (value: number) => string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={`Less ${label}`}
        className="grid size-10 place-items-center rounded-full border-3 border-ink bg-paper text-xl leading-none font-bold disabled:opacity-40"
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        −
      </button>
      <span className="tabular min-w-11 text-center font-display text-lg">{format(value)}</span>
      <button
        type="button"
        aria-label={`More ${label}`}
        className="grid size-10 place-items-center rounded-full border-3 border-ink bg-paper text-xl leading-none font-bold disabled:opacity-40"
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
      >
        +
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDone, 2500);
    return () => clearTimeout(timer);
  }, [message, onDone]);

  if (!message) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4" role="alert">
      <div className="animate-pop inked blob pointer-events-auto max-w-md bg-paper px-4 py-2.5 text-center font-bold">
        {message}
      </div>
    </div>
  );
}

/** Which way the tail points: to whoever is talking. */
const TAILS = {
  downRight: 'top-[calc(100%-3.5px)] right-4',
  downLeft: 'top-[calc(100%-3.5px)] left-4 -scale-x-100',
  left: 'top-1/2 right-[calc(100%-5px)] -translate-y-1/2 rotate-90',
} as const;

/** A speech bubble. It lets taps through, and keeps its words while it shrinks away. */
export function Bubble({
  line,
  tail,
  className,
}: {
  line: string | null;
  tail: keyof typeof TAILS;
  className?: string;
}) {
  const [words, setWords] = useState(line);
  if (line !== null && line !== words) setWords(line);
  return (
    <div role="status" className={cx('pointer-events-none', className)}>
      {words !== null && (
        <p
          key={words}
          className={cx(
            'inked blob-sm relative w-fit bg-paper px-2 py-1 text-center text-[0.9rem] leading-[1.15] font-bold text-balance text-ink',
            line === null ? 'invisible scale-50 opacity-0 transition-all duration-200' : 'animate-pop',
          )}
        >
          {words}
          <svg aria-hidden viewBox="0 0 20 15" className={cx('absolute w-5 overflow-visible', TAILS[tail])}>
            <path d="M2 -1 L18 14 L15 -1z" className="fill-paper" />
            <path d="M2 1.5 L18 14 L15 1.5" className="fill-none stroke-ink" strokeWidth="3.5" strokeLinejoin="round" />
          </svg>
        </p>
      )}
    </div>
  );
}

/** A piece of paper to put things on. */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cx('inked blob min-w-0 bg-cream p-4', className)}>{children}</section>;
}

/** The space every screen lives in: a phone's width, even on a big screen. */
export function Screen({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <main className={cx('safe-top mx-auto flex min-h-dvh max-w-md flex-col overflow-x-clip px-4', className)}>
      {children}
    </main>
  );
}

export function ScreenHeader({
  title,
  onBack,
  children,
}: {
  title: string;
  onBack: () => void;
  /** Something small for the other corner. */
  children?: ReactNode;
}) {
  return (
    <header className="mb-3 flex items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        className="grid size-10 shrink-0 place-items-center rounded-full border-3 border-ink bg-cream"
        aria-label="Back"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="4" aria-hidden>
          <path d="M15 4 L7 12 L15 20" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <h1 className="flex-1 font-display text-3xl leading-none max-[359px]:text-2xl">{title}</h1>
      {children}
    </header>
  );
}

/** Main action pinned to the bottom of the screen, within thumb reach. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="safe-bottom fixed inset-x-0 bottom-0 z-10 bg-linear-to-t from-page from-75% to-transparent px-4 pt-6">
      <div className="mx-auto max-w-md pb-2">{children}</div>
    </div>
  );
}

/** A box to type in. */
export const inputLook =
  'inked blob-sm w-full min-w-0 bg-paper px-4 outline-none placeholder:text-ink-soft/60 focus-within:bg-white';
