import { useState } from 'react';
import { MAX_NAME_LENGTH } from '@whochng/core';
import { MASCOTS, firstFreeMascot } from './mascots';
import { Button, cx } from './ui';

/** Name + lucky mascot. Used for adding players, joining a room, and changing your look. */
export function SeatForm({
  submitLabel,
  taken = [],
  initial,
  autoFocus = false,
  resetAfter = false,
  onSubmit,
}: {
  submitLabel: string;
  /** Mascots others have picked: shown faded, still allowed. */
  taken?: string[];
  initial?: { name: string; mascot: string };
  autoFocus?: boolean;
  /** Clear the form after each success, for adding several people in a row. */
  resetAfter?: boolean;
  /** Resolves to a message if it didn't work, or null if it did. */
  onSubmit: (name: string, mascot: string) => Promise<string | null>;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [mascot, setMascot] = useState(() => initial?.mascot ?? firstFreeMascot(taken));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const problem = await onSubmit(name, mascot);
    setBusy(false);
    setError(problem);
    if (!problem && resetAfter) {
      setName('');
      setMascot(firstFreeMascot([...taken, mascot]));
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="flex gap-2">
        <input
          aria-label="Player name"
          placeholder="Name"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          autoFocus={autoFocus}
          autoComplete="off"
          onChange={(e) => setName(e.target.value)}
          className="min-h-12 min-w-0 flex-1 rounded-2xl bg-paper px-4 text-lg ring-1 ring-line outline-none focus:ring-2 focus:ring-imperial"
        />
        <Button type="submit" disabled={busy || name.trim() === ''}>
          {submitLabel}
        </Button>
      </div>
      {error && (
        <p className="mt-2 text-sm text-lose" role="alert">
          {error}
        </p>
      )}

      <p className="mt-4 mb-2 text-sm font-semibold text-ink-soft">Pick a lucky mascot</p>
      <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Mascot">
        {MASCOTS.map((m) => {
          const selected = m.id === mascot;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={m.name}
              title={m.name}
              onClick={() => setMascot(m.id)}
              className={cx(
                'grid aspect-square place-items-center rounded-2xl text-2xl transition active:scale-95',
                selected ? 'ring-3 ring-imperial' : 'ring-1 ring-line',
                taken.includes(m.id) && !selected && 'opacity-35',
              )}
              style={{ backgroundColor: m.tint }}
            >
              {m.emoji}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-center text-sm font-semibold">{MASCOTS.find((m) => m.id === mascot)?.name}</p>
    </form>
  );
}
