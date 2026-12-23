import type { Access, PlayerId, RoomAction, RoomPhase, Session, SessionAction } from '@whochng/core';

/** Apply a change. Resolves to a message to show if it wasn't allowed, or null if it worked. */
export type Dispatch = (action: SessionAction) => Promise<string | null>;

/** The parts of a game that only exist when everyone is on their own phone. */
export interface RoomInfo {
  code: string;
  hostId: PlayerId | null;
  phase: RoomPhase;
  online: PlayerId[];
  act: (action: RoomAction) => Promise<string | null>;
}

/**
 * What every screen works with. The screens don't care whether the game lives on this
 * phone or in a room; they only check what this person may do.
 */
export interface Game {
  session: Session;
  dispatch: Dispatch;
  access: Access;
  /** null when one phone is shared by the whole table. */
  room: RoomInfo | null;
}
