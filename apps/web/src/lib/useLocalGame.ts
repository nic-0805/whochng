import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SHARED_PHONE,
  SessionError,
  applyAction,
  createSession,
  upgradeSession,
  type Session,
  type SessionAction,
} from '@whochng/core';
import type { Game } from './game';

const STORAGE_KEY = 'whochng:local-game:v1';

function load(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Session;
    return parsed.version === 1 ? upgradeSession(parsed) : null;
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

export interface LocalGame {
  /** null when no game has been started on this phone. */
  game: Game | null;
  startNew: () => void;
  endGame: () => void;
}

/** A game that lives on this phone only, saved to localStorage after every change. */
export function useLocalGame(): LocalGame {
  const [session, setSession] = useState<Session | null>(load);
  // Lets several dispatches in one event handler build on each other.
  const current = useRef(session);

  useEffect(() => save(session), [session]);

  const update = useCallback((next: Session | null) => {
    current.current = next;
    setSession(next);
  }, []);

  const dispatch = useCallback(
    async (action: SessionAction): Promise<string | null> => {
      if (!current.current) return 'No game in progress';
      try {
        update(applyAction(current.current, action));
        return null;
      } catch (error) {
        if (error instanceof SessionError) return error.message;
        throw error;
      }
    },
    [update],
  );

  const startNew = useCallback(() => update(createSession(Date.now())), [update]);
  const endGame = useCallback(() => update(null), [update]);

  const game = useMemo<Game | null>(
    () => session && { session, dispatch, access: SHARED_PHONE, room: null },
    [session, dispatch],
  );

  return { game, startNew, endGame };
}

/** Random id. crypto.randomUUID only exists on https/localhost, so fall back for LAN testing. */
export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
