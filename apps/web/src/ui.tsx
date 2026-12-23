import { useEffect, useId, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { formatCents, type Cents } from '@whochng/core';
import { mascotFor } from './mascots';

export function cx(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------

const AVATAR_SIZES = {
  sm: 'size-9 text-xl',
  md: 'size-12 text-2xl',
  lg: 'size-16 text-4xl',
  xl: 'size-24 text-6xl',
} as const;

export function Avatar({
  mascot,
  size = 'md',
  ring = false,
}: {
  mascot: string;
  size?: keyof typeof AVATAR_SIZES;
  ring?: boolean;
}) {
  const m = mascotFor(mascot);
  return (
    <span
      role="img"
      aria-label={m.name}
      title={m.name}
      className={cx(
        'inline-grid shrink-0 place-items-center rounded-full border-2 leading-none select-none',
        ring ? 'border-gold shadow-[0_0_0_3px_rgb(245_197_66/0.35)]' : 'border-white/70',
        AVATAR_SIZES[size],
      )}
      style={{ backgroundColor: m.tint }}
    >
      {m.emoji}
    </span>
  );
}

// ---------------------------------------------------------------------------

export function Money({ cents, signed = false, className }: { cents: Cents; signed?: boolean; className?: string }) {
  const tone = !signed || cents === 0 ? '' : cents > 0 ? 'text-win' : 'text-lose';
  return (
    <span className={cx('tabular font-display font-semibold', tone, className)}>{formatCents(cents, { signed })}</span>
  );
}

// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'gold' | 'secondary' | 'ghost' | 'onRed' | 'danger';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-imperial text-cream shadow-[0_3px_0_var(--color-imperial-deep)] active:translate-y-[2px] active:shadow-none',
  gold: 'bg-gold text-imperial-deep shadow-[0_3px_0_var(--color-gold-deep)] active:translate-y-[2px] active:shadow-none',
  secondary: 'bg-paper text-ink border border-line',
  ghost: 'text-ink-soft hover:bg-black/5',
  /** A quiet button placed directly on the red background. */
  onRed: 'text-cream hover:bg-white/10',
  danger: 'bg-lose text-white',
};

export function Button({
  variant = 'primary',
  block = false,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; block?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 font-display text-lg font-bold transition',
        'disabled:opacity-45 disabled:shadow-none disabled:active:translate-y-0',
        BUTTON_VARIANTS[variant],
        block && 'w-full',
        className,
      )}
    />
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
      <button aria-label="Close" className="animate-fade-in absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="animate-sheet-up safe-bottom relative max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-cream px-5 pt-3">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" />
        <h2 id={titleId} className="mb-4 font-display text-2xl font-bold">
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
        <span className="block font-semibold">{label}</span>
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
          'relative h-7 w-12 shrink-0 rounded-full transition peer-focus-visible:outline-3 peer-focus-visible:outline-gold',
          checked ? 'bg-imperial' : 'bg-line',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 size-6 rounded-full bg-white shadow transition-all',
            checked ? 'left-[22px]' : 'left-0.5',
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
        className="grid size-9 place-items-center rounded-full bg-paper text-xl font-bold ring-1 ring-line disabled:opacity-40"
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
      >
        −
      </button>
      <span className="tabular min-w-12 text-center font-display text-lg font-bold">{format(value)}</span>
      <button
        type="button"
        aria-label={`More ${label}`}
        className="grid size-9 place-items-center rounded-full bg-paper text-xl font-bold ring-1 ring-line disabled:opacity-40"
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
      <div className="animate-pop pointer-events-auto max-w-md rounded-2xl bg-ink px-4 py-3 text-center text-cream shadow-lg">
        {message}
      </div>
    </div>
  );
}

/** Cream content card used across screens. */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cx('min-w-0 rounded-3xl bg-cream p-4 shadow-[0_6px_0_rgb(0_0_0/0.15)]', className)}>
      {children}
    </section>
  );
}

export function ScreenHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <header className="mb-4 flex items-center gap-2 text-cream">
      <button type="button" onClick={onBack} className="rounded-full px-2 py-1 text-2xl" aria-label="Back">
        ←
      </button>
      <h1 className="flex-1 font-display text-3xl font-extrabold">{title}</h1>
    </header>
  );
}

/** Main action pinned to the bottom of the screen, within thumb reach. */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="safe-bottom fixed inset-x-0 bottom-0 z-10 bg-gradient-to-t from-imperial-deep via-imperial-deep/90 to-transparent px-4 pt-6">
      <div className="mx-auto max-w-md">{children}</div>
    </div>
  );
}
