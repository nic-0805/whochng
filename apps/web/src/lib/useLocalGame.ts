import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SHARED_PHONE,
  SessionError,
  applyAction,
  createSession,
  normalizeMobile,
  type PayNowNumbers,
  type PlayerId,
  type Session,
  type SessionAction,
} from '@whochng/core';
import type { Game } from './game';

const STORAGE_KEY = 'whochng:local-game:v1';
const PAYNOW_KEY = 'whochng:local-game-paynow:v1';

function load(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    // Games from before results were tapped in can't be read any more.
    return parsed.version === 2 ? parsed : null;
  } catch {
    return null;
  }
}

function save(session: Session | null): void {
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage full or blocked (private mode). The game still works until the tab closes.
  }
}

function loadPayNow(): PayNowNumbers {
  try {
    return JSON.parse(localStorage.getItem(PAYNOW_KEY) ?? '{}') as PayNowNumbers;
  } catch {
    return {};
  }
}

function savePayNow(numbers: PayNowNumbers): void {
  try {
    if (Object.keys(numbers).length > 0) localStorage.setItem(PAYNOW_KEY, JSON.stringify(numbers));
    else localStorage.removeItem(PAYNOW_KEY);
  } catch {
    // Same as above: fine until the tab closes.
  }
}

export interface LocalGame {
  /** null when no game has been started on this phone. */
  game: Game | null;
  startNew: () => void;
  endGame: () => void;
}

/** A game that lives on this phone only, saved to localStorage after every change. */
export function useLocalGame(): LocalGame {
  const [session, setSession] = useState<Session | null>(load);
  const [numbers, setNumbers] = useState(loadPayNow);
  // Lets several dispatches in one event handler build on each other.
  const current = useRef(session);

  useEffect(() => save(session), [session]);
  useEffect(() => savePayNow(numbers), [numbers]);

  const update = useCallback((next: Session | null) => {
    current.current = next;
    setSession(next);
  }, []);

  const dispatch = useCallback(
    async (action: SessionAction): Promise<string | null> => {
      if (!current.current) return 'No game in progress';
      try {
        update(applyAction(current.current, action, Date.now()));
        return null;
      } catch (error) {
        if (error instanceof SessionError) return error.message;
        throw error;
      }
    },
    [update],
  );

  const setPayNow = useCallback(async (playerId: PlayerId, text: string | null): Promise<string | null> => {
    const mobile = text === null ? null : normalizeMobile(text);
    if (text !== null && mobile === null) return 'Enter a Singapore mobile number, like 9123 4567';
    setNumbers(({ [playerId]: _old, ...others }) => (mobile === null ? others : { ...others, [playerId]: mobile }));
    return null;
  }, []);

  // Friends' phone numbers go when their game goes.
  const reset = useCallback(
    (next: Session | null) => {
      update(next);
      setNumbers({});
    },
    [update],
  );
  const startNew = useCallback(() => reset(createSession(Date.now())), [reset]);
  const endGame = useCallback(() => reset(null), [reset]);

  const game = useMemo<Game | null>(
    () => session && { session, dispatch, access: SHARED_PHONE, payNow: { numbers, save: setPayNow }, room: null },
    [session, dispatch, numbers, setPayNow],
  );

  return { game, startNew, endGame };
}

/** Random id. crypto.randomUUID only exists on https/localhost, so fall back for LAN testing. */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
