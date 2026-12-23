import { useEffect, useState } from 'react';
import { ROOM_CODE_LENGTH, normalizeRoomCode, type RoomPreview } from '@whochng/core';
import { SeatForm } from '../SeatForm';
import { createRoom, findRoom, joinRoom } from '../lib/rooms';
import { Button, Card, ScreenHeader } from '../ui';

export function CreateRoom({ onSeated, onBack }: { onSeated: (code: string) => void; onBack: () => void }) {
  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-8">
      <ScreenHeader title="Create a room" onBack={onBack} />
      <Card>
        <p className="mb-4 text-ink-soft">You'll be the host. Everyone else joins on their own phone with a code.</p>
        <SeatForm
          submitLabel="Create"
          autoFocus
          onSubmit={async (name, mascot) => {
            const result = await createRoom({ name, mascot });
            if ('error' in result) return result.error;
            onSeated(result.seat.code);
            return null;
          }}
        />
      </Card>
    </main>
  );
}

/** Type the code, then pick a name. Invite links skip straight to the second step. */
export function JoinRoom({
  code,
  onCode,
  onSeated,
  onBack,
}: {
  code: string | null;
  onCode: (code: string) => void;
  onSeated: (code: string) => void;
  onBack: () => void;
}) {
  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-8">
      <ScreenHeader title={code ? `Join room ${code}` : 'Join a room'} onBack={onBack} />
      <Card>{code ? <PickSeat key={code} code={code} onSeated={onSeated} /> : <EnterCode onCode={onCode} />}</Card>
    </main>
  );
}

function EnterCode({ onCode }: { onCode: (code: string) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const code = normalizeRoomCode(text);

  const submit = async () => {
    if (!code) return;
    setBusy(true);
    const found = await findRoom(code);
    setBusy(false);
    if ('error' in found) setError(found.error);
    else onCode(code);
  };

  return (
    <form
      className="grid grid-cols-1 gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-ink-soft">Ask the host for the {ROOM_CODE_LENGTH}-letter code.</p>
      <input
        aria-label="Room code"
        value={text}
        autoFocus
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={ROOM_CODE_LENGTH + 3}
        onChange={(e) => {
          setText(e.target.value.toUpperCase());
          setError(null);
        }}
        className="w-full rounded-2xl bg-paper py-3 text-center font-display text-4xl font-extrabold tracking-[0.3em] ring-1 ring-line outline-none focus:ring-2 focus:ring-imperial"
      />
      {error && (
        <p className="text-sm text-lose" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" block disabled={!code || busy}>
        Next
      </Button>
    </form>
  );
}

function PickSeat({ code, onSeated }: { code: string; onSeated: (code: string) => void }) {
  const [found, setFound] = useState<{ preview: RoomPreview } | { error: string } | null>(null);
  // Someone opening an old invite should hear about it before typing their name.
  useEffect(() => {
    let current = true;
    void findRoom(code).then((answer) => current && setFound(answer));
    return () => {
      current = false;
    };
  }, [code]);

  if (!found) return <p className="py-4 text-center text-ink-soft">Finding the room…</p>;
  if ('error' in found) {
    return (
      <p className="py-4 text-center" role="alert">
        {found.error}
      </p>
    );
  }
  return (
    <SeatForm
      submitLabel="Join"
      autoFocus
      taken={found.preview.mascots}
      onSubmit={async (name, mascot) => {
        const result = await joinRoom(code, { name, mascot });
        if ('error' in result) return result.error;
        onSeated(code);
        return null;
      }}
    />
  );
}
