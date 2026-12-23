import { useEffect, useState } from 'react';
import { ROOM_CODE_LENGTH, normalizeRoomCode, type RoomPreview } from '@whochng/core';
import { SeatPage } from '../SeatForm';
import { LiveCharacter } from '../characters';
import { createRoom, findRoom, joinRoom } from '../lib/rooms';
import { usePageColor } from '../lib/usePageColor';
import { Button, Card, Screen, ScreenHeader, cx, inputLook } from '../ui';

/** You'll be the host. Everyone else joins on their own phone with the code. */
export function CreateRoom({ onSeated, onBack }: { onSeated: (code: string) => void; onBack: () => void }) {
  return (
    <Screen>
      <ScreenHeader title="Who are you?" onBack={onBack} />
      <SeatPage
        submitLabel="Create"
        onSubmit={async (name, mascot) => {
          const result = await createRoom({ name, mascot });
          if ('error' in result) return result.error;
          onSeated(result.seat.code);
          return null;
        }}
      />
    </Screen>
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
    <Screen>
      <ScreenHeader title={code ? `Join room ${code}` : 'Join a room'} onBack={onBack} />
      {code ? <PickSeat key={code} code={code} onSeated={onSeated} /> : <EnterCode onCode={onCode} />}
    </Screen>
  );
}

function EnterCode({ onCode }: { onCode: (code: string) => void }) {
  usePageColor('#ff8fb6');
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
      className="flex flex-1 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-lg font-bold">Ask the host for the {ROOM_CODE_LENGTH}-letter code.</p>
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
        className={cx(inputLook, 'py-3 text-center font-display text-6xl tracking-[0.15em]')}
      />
      {error && (
        <p className="font-bold" role="alert">
          {error}
        </p>
      )}
      <Button type="submit" block disabled={!code || busy}>
        Next
      </Button>
      <div className="grid flex-1 content-center justify-items-center">
        <LiveCharacter mascot="back" className="h-52" />
      </div>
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

  if (!found) return <p className="py-4 text-center text-lg font-bold">Finding the room…</p>;
  if ('error' in found) {
    return (
      <Card className="text-center text-lg font-bold">
        <p role="alert">{found.error}</p>
      </Card>
    );
  }
  return (
    <SeatPage
      submitLabel="Join"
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
