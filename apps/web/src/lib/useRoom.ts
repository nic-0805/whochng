import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { SeatCredentials } from '@whochng/core';
import { INITIAL_STATE, RoomConnection, type RoomState } from './roomConnection';

const nothing = () => () => {};
const initial = () => INITIAL_STATE;

/** Keep a live connection to a room for as long as the component is on screen. */
export function useRoom(
  seat: SeatCredentials,
  onNotice: (notice: string) => void,
): { state: RoomState; connection: RoomConnection | null } {
  const [connection, setConnection] = useState<RoomConnection | null>(null);
  const notify = useRef(onNotice);
  useEffect(() => {
    notify.current = onNotice;
  });

  useEffect(() => {
    const opened = new RoomConnection(seat, (notice) => notify.current(notice));
    setConnection(opened);
    return () => opened.close();
  }, [seat]);

  const state = useSyncExternalStore(connection?.subscribe ?? nothing, connection?.getState ?? initial);
  return { state, connection };
}
