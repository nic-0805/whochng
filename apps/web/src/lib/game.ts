import type { Access, PayNowNumbers, PlayerId, RoomAction, RoomPhase, Session, SessionAction } from '@whochng/core';

/** Apply a change. Resolves to a message to show if it wasn't allowed, or null if it worked. */
export type Dispatch = (action: SessionAction) => Promise<string | null>;

/** The parts of a game that only exist when everyone is on their own phone. */
export interface RoomInfo {
  code: string;
  hostId: PlayerId | null;
  phase: RoomPhase;
  online: PlayerId[];
  act: (action: RoomAction) => Promise<string | null>;
  /** Tell the table, and go home. */
  leave: () => Promise<void>;
}

export interface PayNow {
  /** The numbers this phone may see. In a room: yours, and those of people you owe. */
  numbers: PayNowNumbers;
  /** Resolves to a message if it didn't work, or null if it did. null removes the number. */
  save: (playerId: PlayerId, mobile: string | null) => Promise<string | null>;
}

/**
 * What every screen works with. The screens don't care whether the game lives on this
 * phone or in a room; they only check what this person may do.
 */
export interface Game {
  session: Session;
  dispatch: Dispatch;
  access: Access;
  payNow: PayNow;
  /** null when one phone is shared by the whole table. */
  room: RoomInfo | null;
}
