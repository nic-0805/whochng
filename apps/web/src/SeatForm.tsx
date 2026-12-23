import { useState } from 'react';
import { MAX_NAME_LENGTH } from '@whochng/core';
import { CHARACTERS, CharacterArt, LiveCharacter, characterFor, randomFreeCharacter } from './characters';
import { usePageColor } from './lib/usePageColor';
import { Button, cx, inputLook } from './ui';

interface SeatFormProps {
  submitLabel: string;
  /** Characters others have picked: shown faded, still allowed. */
  taken?: string[];
  initial?: { name: string; mascot: string };
  /** Clear the form after each success, for adding several people in a row. */
  resetAfter?: boolean;
  /** Resolves to a message if it didn't work, or null if it did. */
  onSubmit: (name: string, mascot: string) => Promise<string | null>;
}

/** Who are you? A character and a name. Used for joining, adding players, and changing your look. */
export function SeatForm(props: SeatFormProps) {
  const seat = useSeat(props);
  const character = characterFor(seat.mascot);
  return (
    <form onSubmit={seat.submit}>
      <div className="mb-3 flex items-center gap-3">
        <div className="inked blob w-28 shrink-0 p-1.5" style={{ backgroundColor: character.color }}>
          <LiveCharacter mascot={seat.mascot} />
        </div>
        <div>
          <p className="font-display text-2xl leading-none">{character.name}</p>
          <p className="mt-1.5 text-ink-soft">{character.line}</p>
        </div>
      </div>
      <Faces seat={seat} />
      <NameAndSubmit seat={seat} submitLabel={props.submitLabel} />
    </form>
  );
}

/** The same, filling the screen: the first thing people do in the app. */
export function SeatPage(props: SeatFormProps) {
  const seat = useSeat(props);
  const character = characterFor(seat.mascot);
  usePageColor(character.color);
  return (
    <form onSubmit={seat.submit} className="flex flex-1 flex-col pb-4">
      <div className="grid flex-1 content-center justify-items-center text-center">
        <LiveCharacter
          key={seat.mascot}
          mascot={seat.mascot}
          className="h-[clamp(8rem,calc(100dvh-26rem),19rem)] [--reaction:pop_0.26s_ease-out] [--wait:0.26s]"
        />
        <p className="mt-2 font-display text-3xl leading-none">{character.name}</p>
        <p className="mt-1.5 min-h-6 max-w-xs">{character.line}</p>
      </div>
      <div className="mt-3">
        <Faces seat={seat} />
        <NameAndSubmit seat={seat} submitLabel={props.submitLabel} />
      </div>
    </form>
  );
}

function useSeat({ taken = [], initial, resetAfter = false, onSubmit }: SeatFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [mascot, setMascot] = useState<string>(() => initial?.mascot ?? randomFreeCharacter(taken));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    const problem = await onSubmit(name, mascot);
    setBusy(false);
    setError(problem);
    if (!problem && resetAfter) {
      setName('');
      setMascot(randomFreeCharacter([...taken, mascot]));
    }
  };
  const submit = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    void send();
  };
  return { name, setName, mascot, setMascot, taken, error, busy, submit };
}

type Seat = ReturnType<typeof useSeat>;

function Faces({ seat }: { seat: Seat }) {
  return (
    <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Character">
      {CHARACTERS.map((c) => {
        const selected = c.id === characterFor(seat.mascot).id;
        return (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={c.name}
            onClick={() => seat.setMascot(c.id)}
            className={cx(
              'blob-sm aspect-square overflow-hidden border-3 border-ink transition active:scale-95',
              selected && 'scale-108 shadow-[0_0_0_3px_var(--color-paper),0_0_0_6px_var(--color-ink)]',
              seat.taken.includes(c.id) && !selected && 'opacity-35',
            )}
            style={{ backgroundColor: c.color }}
          >
            <CharacterArt mascot={c.id} faceOnly className="size-full" />
          </button>
        );
      })}
    </div>
  );
}

function NameAndSubmit({ seat, submitLabel }: { seat: Seat; submitLabel: string }) {
  return (
    <>
      <div className="mt-4 flex gap-2.5">
        <input
          aria-label="Player name"
          placeholder="Name"
          value={seat.name}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          onChange={(e) => seat.setName(e.target.value)}
          className={cx(inputLook, 'min-h-13 flex-1 text-lg font-bold')}
        />
        <Button type="submit" disabled={seat.busy || seat.name.trim() === ''}>
          {submitLabel}
        </Button>
      </div>
      {seat.error && (
        <p className="mt-3 font-bold text-lose-deep" role="alert">
          {seat.error}
        </p>
      )}
    </>
  );
}
