/** Creating and joining rooms, and remembering which seat belongs to this phone. */
import type { JoinRequest, RoomPreview, SeatCredentials } from '@whochng/core';

export type SeatResult = { seat: SeatCredentials } | { error: string };

export const createRoom = (me: JoinRequest) => requestSeat('/api/rooms', me);
export const joinRoom = (code: string, me: JoinRequest) => requestSeat(`/api/rooms/${code}/join`, me);

async function requestSeat(path: string, me: JoinRequest): Promise<SeatResult> {
  const answer = await call(path, { method: 'POST', body: JSON.stringify(me) });
  if ('error' in answer) return answer;
  const seat = answer.data as SeatCredentials;
  rememberSeat(seat);
  return { seat };
}

export async function findRoom(code: string): Promise<{ preview: RoomPreview } | { error: string }> {
  const answer = await call(`/api/rooms/${code}`);
  return 'error' in answer ? answer : { preview: answer.data as RoomPreview };
}

async function call(path: string, init?: RequestInit): Promise<{ data: unknown } | { error: string }> {
  try {
    const response = await fetch(path, init);
    const data = (await response.json()) as { message?: string };
    return response.ok ? { data } : { error: data.message ?? 'Something went wrong. Try again.' };
  } catch {
    return { error: "Can't reach WhoChng. Check your connection." };
  }
}

/** The link to share. Opening it goes straight to picking a name. */
export function inviteLink(code: string): string {
  return `${location.origin}/#/r/${code}`;
}

// ---------------------------------------------------------------------------
// Seats this phone holds, newest first. The token is what gets you back in after a refresh.

const STORAGE_KEY = 'whochng:seats:v1';
const MAX_SEATS = 5;

export function savedSeats(): SeatCredentials[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as SeatCredentials[];
  } catch {
    return [];
  }
}

export function savedSeat(code: string): SeatCredentials | null {
  return savedSeats().find((s) => s.code === code) ?? null;
}

function rememberSeat(seat: SeatCredentials): void {
  store([seat, ...savedSeats().filter((s) => s.code !== seat.code)].slice(0, MAX_SEATS));
}

export function forgetSeat(code: string): void {
  store(savedSeats().filter((s) => s.code !== code));
}

function store(seats: SeatCredentials[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seats));
  } catch {
    // Private mode. You can still play, but a refresh will lose your seat.
  }
}
